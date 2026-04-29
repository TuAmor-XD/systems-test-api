package routes

import (
	"context"
	"database/sql"
	"log"
	"net/http"
	"time"

	"github.com/TuAmor-XD/feedback-api-t2/internal/handlers"
	_ "github.com/lib/pq"
)

// Router manages HTTP route registration for the feedback API
type Router struct {
	app *handlers.Application
	mux *http.ServeMux
}

// NewRouter creates a new Router instance with the given application handlers
func NewRouter(app *handlers.Application) *Router {
	return &Router{
		app: app,
		mux: http.NewServeMux(),
	}
}

// SetupRoutes configures all API routes with CORS middleware
func (r *Router) SetupRoutes() {
	// CORS preflight handlers
	r.mux.HandleFunc("OPTIONS /feedback", r.corsHandler)
	r.mux.HandleFunc("OPTIONS /feedback/{id}", r.corsHandler)

	// Feedback endpoints
	r.mux.HandleFunc("POST /feedback", r.withCORS(r.app.CreateFeedback))
	r.mux.HandleFunc("GET /feedback", r.withCORS(r.app.ListFeedback))
	r.mux.HandleFunc("GET /feedback/{id}", r.withCORS(r.app.GetFeedback))
	r.mux.HandleFunc("DELETE /feedback/{id}", r.withCORS(r.app.DeleteFeedback))
}

// GetMux returns the configured ServeMux for use in the HTTP server
func (r *Router) GetMux() *http.ServeMux {
	return r.mux
}

// withCORS wraps a handler with CORS headers
func (r *Router) withCORS(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, req *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		next(w, req)
	}
}

// corsHandler handles CORS preflight requests
func (r *Router) corsHandler(w http.ResponseWriter, req *http.Request) {
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
	w.WriteHeader(http.StatusNoContent)
}

// LogRoutes prints registered routes to the console
func (r *Router) LogRoutes() {
	log.Println("Starting server on :4000")
	log.Println()
	log.Println("  POST   /feedback        — submit a new feedback entry")
	log.Println("  GET    /feedback        — list all feedback (newest first)")
	log.Println("  GET    /feedback/{id}   — get a single feedback entry")
	log.Println("  DELETE /feedback/{id}   — delete a feedback entry")
}

// ConfigureDB sets up the database connection pool
func ConfigureDB(dsn string) (*sql.DB, error) {
	db, err := sql.Open("postgres", dsn)
	if err != nil {
		return nil, err
	}

	db.SetMaxOpenConns(25)
	db.SetMaxIdleConns(10)
	db.SetConnMaxIdleTime(15 * time.Minute)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	err = db.PingContext(ctx)
	if err != nil {
		db.Close()
		return nil, err
	}

	log.Println("Database connection pool established")
	return db, nil
}