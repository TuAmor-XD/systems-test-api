// ============================================================
// CONFIGURATION
// ============================================================
const API_URL = "http://localhost:4000";

// ============================================================
// OBSERVER PATTERN IMPLEMENTATION
// ============================================================

/**
 * Subject - The base class that manages observers
 */
class Subject {
  constructor() {
    this.observers = [];
  }

  /**
   * Subscribe an observer to receive notifications
   * @param {Function} observer - Callback function that receives the data
   * @returns {Function} Unsubscribe function
   */
  subscribe(observer) {
    this.observers.push(observer);
    // Return unsubscribe function
    return () => {
      this.observers = this.observers.filter(obs => obs !== observer);
    };
  }

  /**
   * Emit/Notify all observers with the given data
   * @param {*} data - Data to pass to observers
   */
  notify(data) {
    this.observers.forEach(observer => {
      try {
        observer(data);
      } catch (error) {
        console.error('Observer error:', error);
      }
    });
  }

  /**
   * Get the number of subscribed observers
   */
  getObserverCount() {
    return this.observers.length;
  }

  /**
   * Clear all observers
   */
  clearObservers() {
    this.observers = [];
  }
}

/**
 * ApiEvent - Represents an API request/response event
 */
class ApiEvent {
  constructor(method, url, options = {}) {
    this.id = crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).substr(2);
    this.method = method.toUpperCase();
    this.url = url;
    this.options = options;
    this.startTime = Date.now();
    this.endTime = null;
    this.duration = null;
    this.status = null;
    this.statusText = null;
    this.response = null;
    this.error = null;
    this.state = 'pending'; // pending, success, error
  }

  complete(response) {
    this.endTime = Date.now();
    this.duration = this.endTime - this.startTime;
    this.status = response.status;
    this.statusText = response.statusText;
    this.response = response;
    this.state = response.ok ? 'success' : 'error';
  }

  fail(error) {
    this.endTime = Date.now();
    this.duration = this.endTime - this.startTime;
    this.error = error;
    this.state = 'error';
  }

  toJSON() {
    return {
      id: this.id,
      method: this.method,
      url: this.url,
      state: this.state,
      status: this.status,
      statusText: this.statusText,
      duration: this.duration,
      startTime: new Date(this.startTime).toLocaleTimeString(),
      endTime: this.endTime ? new Date(this.endTime).toLocaleTimeString() : null,
      error: this.error ? this.error.message : null
    };
  }
}

/**
 * ApiEventBus - Central event bus for API operations
 * Uses Observer pattern to notify subscribers of API events
 */
class ApiEventBus extends Subject {
  constructor() {
    super();
    this.events = [];
    this.maxEvents = 50;
  }

  /**
   * Emit an API event to all observers
   */
  emit(event) {
    // Store event
    this.events.unshift(event);
    if (this.events.length > this.maxEvents) {
      this.events.pop();
    }
    // Notify all observers
    super.notify(event);
  }

  /**
   * Interceptor wrapper for fetch that automatically emits events
   */
  async interceptFetch(url, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const apiEvent = new ApiEvent(method, url, options);

    // Emit start event
    this.emit({ ...apiEvent.toJSON(), phase: 'start' });

    try {
      const response = await fetch(url, options);
      apiEvent.complete(response);

      // Clone response body for logging (only for small responses)
      if (response.ok && response.headers.get('content-length')) {
        const length = parseInt(response.headers.get('content-length'));
        if (length < 10000) { // Only log small responses
          try {
            apiEvent.body = await response.clone().json();
          } catch (e) {
            // Ignore if not JSON
          }
        }
      }

      // Emit end event
      this.emit({ ...apiEvent.toJSON(), phase: 'end' });
      return response;
    } catch (error) {
      apiEvent.fail(error);
      // Emit error event
      this.emit({ ...apiEvent.toJSON(), phase: 'error' });
      throw error;
    }
  }

  /**
   * Convenience methods for HTTP methods
   */
  async get(url) {
    return this.interceptFetch(url, { method: 'GET' });
  }

  async post(url, body) {
    return this.interceptFetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  }

  async put(url, body) {
    return this.interceptFetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  }

  async patch(url, body) {
    return this.interceptFetch(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  }

  async delete(url) {
    return this.interceptFetch(url, { method: 'DELETE' });
  }

  /**
   * Get recent events
   */
  getRecentEvents(count = 10) {
    return this.events.slice(0, count);
  }

  /**
   * Clear all events
   */
  clearEvents() {
    this.events = [];
    this.notify({ type: 'clear' });
  }
}

// Create global event bus instance
const apiBus = new ApiEventBus();

// ============================================================
// OBSERVERS
// ============================================================

/**
 * ActivityLogObserver - Displays API activity in the log panel
 */
class ActivityLogObserver {
  constructor() {
    this.itemsContainer = document.getElementById('activityItems');
    this.emptyMessage = document.getElementById('activityEmpty');
    this.countBadge = document.getElementById('activityCount');
    this.eventCount = 0;
  }

  handleEvent(data) {
    if (data.type === 'clear') {
      this.clear();
      return;
    }

    // Only display end/error phase events
    if (data.phase !== 'end' && data.phase !== 'error') {
      return;
    }

    this.eventCount++;
    this.updateCount();

    // Hide empty message
    if (this.emptyMessage) {
      this.emptyMessage.style.display = 'none';
    }

    // Create activity item
    const item = this.createActivityItem(data);
    this.itemsContainer.insertBefore(item, this.itemsContainer.firstChild);

    // Limit displayed items
    while (this.itemsContainer.children.length > 20) {
      this.itemsContainer.removeChild(this.itemsContainer.lastChild);
    }
  }

  createActivityItem(data) {
    const div = document.createElement('div');
    div.className = 'activity-item';

    const statusClass = data.state === 'success' ? 'status-success' : 'status-error';
    const statusText = data.state === 'success' ? `${data.status} OK` : (data.error || `${data.status} Error`);

    div.innerHTML = `
      <div>
        <span class="activity-method method-${data.method}">${data.method}</span>
        <span class="activity-status ${statusClass}">${statusText}</span>
      </div>
      <div class="activity-url">${this.escapeHtml(data.url.replace(API_URL, ''))}</div>
      <div class="activity-time">
        ${data.startTime}
        ${data.duration !== null ? `<span class="activity-duration">${data.duration}ms</span>` : ''}
      </div>
    `;

    return div;
  }

  updateCount() {
    if (this.countBadge) {
      this.countBadge.textContent = this.eventCount;
    }
  }

  clear() {
    this.itemsContainer.innerHTML = '';
    this.eventCount = 0;
    this.updateCount();
    if (this.emptyMessage) {
      this.emptyMessage.style.display = 'block';
    }
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
}

/**
 * ToastObserver - Shows toast notifications for API events
 */
class ToastObserver {
  constructor() {
    this.container = document.getElementById('toastContainer');
    this.maxToasts = 3;
  }

  handleEvent(data) {
    if (data.type === 'clear') {
      return;
    }

    // Only show toasts for completed requests
    if (data.phase !== 'end' && data.phase !== 'error') {
      return;
    }

    // Remove oldest toast if at max
    while (this.container.children.length >= this.maxToasts) {
      this.container.removeChild(this.container.firstChild);
    }

    const toast = this.createToast(data);
    this.container.appendChild(toast);

    // Auto-remove after 5 seconds
    setTimeout(() => {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 5000);
  }

  createToast(data) {
    const div = document.createElement('div');
    const isSuccess = data.state === 'success';
    const isError = data.state === 'error';

    div.className = `toast toast-${isSuccess ? 'success' : 'error'}`;

    const icon = isSuccess ? '✅' : '❌';
    let message = `${data.method} ${data.url.replace(API_URL, '')} `;
    message += isSuccess ? `completed in ${data.duration}ms` : `failed`;

    div.innerHTML = `
      <span class="toast-icon">${icon}</span>
      <span class="toast-message">${message}</span>
    `;

    return div;
  }
}

/**
 * ConsoleObserver - Logs API events to browser console
 */
class ConsoleObserver {
  handleEvent(data) {
    if (data.type === 'clear') {
      return;
    }

    const prefix = `[API ${data.phase?.toUpperCase()}]`;
    const colors = {
      GET: '#28a745',
      POST: '#007bff',
      PUT: '#ffc107',
      DELETE: '#dc3545',
      PATCH: '#6f42c1'
    };

    const color = colors[data.method] || '#666';
    const logMsg = `%c${prefix} %c${data.method}%c ${data.url.replace(API_URL, '')} %c${data.state} ${data.duration ? data.duration + 'ms' : ''}`;

    if (data.phase === 'start') {
      console.log(logMsg, `color: ${color}; font-weight: bold`, `color: ${color}; font-weight: bold`, '', 'color: #ffc107');
    } else if (data.state === 'success') {
      console.log(logMsg, `color: ${color}; font-weight: bold`, `color: ${color}; font-weight: bold`, '', 'color: #28a745');
    } else {
      console.log(logMsg, `color: ${color}; font-weight: bold`, `color: ${color}; font-weight: bold`, '', 'color: #dc3545');
    }
  }
}

// ============================================================
// INITIALIZE OBSERVERS
// ============================================================

// Create observer instances
const activityLogObserver = new ActivityLogObserver();
const toastObserver = new ToastObserver();
const consoleObserver = new ConsoleObserver();

// Subscribe observers to the event bus
apiBus.subscribe(activityLogObserver.handleEvent.bind(activityLogObserver));
apiBus.subscribe(toastObserver.handleEvent.bind(toastObserver));
apiBus.subscribe(consoleObserver.handleEvent.bind(consoleObserver));

console.log('[Observer Pattern] Initialized with', apiBus.getObserverCount(), 'observers');

// ============================================================
// UI FUNCTIONS
// ============================================================

function toggleActivityLog() {
  const body = document.getElementById('activityLogBody');
  const btn = document.getElementById('toggleBtn');
  body.classList.toggle('collapsed');
  btn.textContent = body.classList.contains('collapsed') ? '▶' : '▼';
}

function clearActivityLog() {
  apiBus.clearEvents();
  activityLogObserver.clear();
}

function showStatus(message, type) {
  const el = document.getElementById("statusMessage");
  el.textContent = message;
  el.className = "status-message " + type;
  setTimeout(() => {
    el.className = "status-message";
  }, 5000);
}

function clearErrors() {
  document.querySelectorAll(".error-message").forEach(el => {
    el.classList.remove("visible");
    el.textContent = "";
  });
}

function showFieldError(field, message) {
  const errorEl = document.getElementById(field + "Error");
  if (errorEl) {
    errorEl.textContent = message;
    errorEl.classList.add("visible");
  }
}

async function submitFeedback(event) {
  event.preventDefault();
  clearErrors();

  const submitBtn = document.getElementById("submitBtn");
  submitBtn.disabled = true;
  submitBtn.textContent = "Submitting...";

  const data = {
    name: document.getElementById("name").value.trim(),
    email: document.getElementById("email").value.trim(),
    subject: document.getElementById("subject").value.trim(),
    message: document.getElementById("message").value.trim()
  };

  try {
    // Use apiBus.post() instead of direct fetch
    const res = await apiBus.post(API_URL + "/feedback", data);

    const result = await res.json();

    if (!res.ok) {
      if (result.errors) {
        Object.entries(result.errors).forEach(([field, msg]) => {
          showFieldError(field, msg);
        });
      } else {
        showStatus(result.error || "Failed to submit feedback", "error");
      }
      return;
    }

    showStatus("Feedback sent successfully!", "success");
    document.getElementById("feedbackForm").reset();
    loadFeedback();

  } catch (err) {
    console.error(err);
    showStatus("Error connecting to server. Is the backend running?", "error");
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Submit Feedback";
  }
}

async function loadFeedback() {
  const listEl = document.getElementById("feedbackList");
  listEl.innerHTML = '<div class="loading">Loading feedback...</div>';

  try {
    // Use apiBus.get() instead of direct fetch
    const res = await apiBus.get(API_URL + "/feedback");

    if (!res.ok) {
      throw new Error("Failed to load feedback");
    }

    const data = await res.json();
    const feedbacks = data.feedback || [];

    if (feedbacks.length === 0) {
      listEl.innerHTML = '<div class="loading">No feedback submitted yet.</div>';
      return;
    }

    listEl.innerHTML = feedbacks.map(f => `
      <div class="feedback-item">
        <h4>${escapeHtml(f.subject)}</h4>
        <p><strong>${escapeHtml(f.name)}</strong> (${escapeHtml(f.email)})</p>
        <p>${escapeHtml(f.message)}</p>
        <div class="meta">Submitted: ${new Date(f.created_at).toLocaleString()}</div>
        <button class="btn-delete" onclick="deleteFeedback('${f.id}')">Delete</button>
      </div>
    `).join("");

  } catch (err) {
    console.error(err);
    listEl.innerHTML = '<div class="loading">Error loading feedback. Is the backend running?</div>';
  }
}

async function deleteFeedback(id) {
  if (!confirm("Are you sure you want to delete this feedback?")) {
    return;
  }

  try {
    // Use apiBus.delete() instead of direct fetch
    const res = await apiBus.delete(API_URL + "/feedback/" + id);

    if (res.status === 204) {
      showStatus("Feedback deleted successfully", "success");
      loadFeedback();
    } else {
      showStatus("Failed to delete feedback", "error");
    }
  } catch (err) {
    console.error(err);
    showStatus("Error deleting feedback", "error");
  }
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

// Load feedback on page load
document.addEventListener("DOMContentLoaded", loadFeedback);