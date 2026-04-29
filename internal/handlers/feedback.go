package handlers

import (
	"context"
	"database/sql"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/TuAmor-XD/feedback-api-t2/internal/helpers"
	"github.com/TuAmor-XD/feedback-api-t2/internal/models"
)

type Application struct {
	DB *sql.DB
}

func (app *Application) CreateFeedback(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Name    string `json:"name"`
		Email   string `json:"email"`
		Subject string `json:"subject"`
		Message string `json:"message"`
	}

	err := helpers.ReadJSON(w, r, &input)
	if err != nil {
		helpers.BadRequest(w, err.Error())
		return
	}

	input.Name = strings.TrimSpace(input.Name)
	input.Email = strings.TrimSpace(input.Email)
	input.Subject = strings.TrimSpace(input.Subject)
	input.Message = strings.TrimSpace(input.Message)

	fieldErrors := map[string]string{}

	if input.Name == "" {
		fieldErrors["name"] = "must be provided"
	}
	if input.Email == "" {
		fieldErrors["email"] = "must be provided"
	} else if !helpers.ValidEmail(input.Email) {
		fieldErrors["email"] = "must be a valid email address"
	}
	if input.Subject == "" {
		fieldErrors["subject"] = "must be provided"
	}
	if input.Message == "" {
		fieldErrors["message"] = "must be provided"
	}

	if len(fieldErrors) > 0 {
		helpers.FailedValidation(w, fieldErrors)
		return
	}

	query := `
	INSERT INTO feedback (name, email, subject, message)
	VALUES ($1, $2, $3, $4)
	RETURNING id, created_at`

	ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
	defer cancel()

	var f models.Feedback
	f.Name = input.Name
	f.Email = input.Email
	f.Subject = input.Subject
	f.Message = input.Message

	err = app.DB.QueryRowContext(ctx, query,
		input.Name, input.Email, input.Subject, input.Message,
	).Scan(&f.ID, &f.CreatedAt)

	if err != nil {
		helpers.ServerError(w, err)
		return
	}

	location := "/feedback/" + f.ID

	extra := http.Header{
		"Location": []string{location},
	}

	err = helpers.WriteJSON(w, http.StatusCreated, helpers.Envelope{"feedback": f}, extra)
	if err != nil {
		helpers.ServerError(w, err)
	}
}

func (app *Application) ListFeedback(w http.ResponseWriter, r *http.Request) {
	query := `
	SELECT id, name, email, subject, message, created_at
	FROM feedback
	ORDER BY created_at DESC`

	ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
	defer cancel()

	rows, err := app.DB.QueryContext(ctx, query)
	if err != nil {
		helpers.ServerError(w, err)
		return
	}
	defer rows.Close()

	var submissions []models.Feedback

	for rows.Next() {
		var f models.Feedback
		err := rows.Scan(&f.ID, &f.Name, &f.Email, &f.Subject, &f.Message, &f.CreatedAt)
		if err != nil {
			helpers.ServerError(w, err)
			return
		}
		submissions = append(submissions, f)
	}

	if err = rows.Err(); err != nil {
		helpers.ServerError(w, err)
		return
	}

	err = helpers.WriteJSON(w, http.StatusOK, helpers.Envelope{"feedback": submissions}, nil)
	if err != nil {
		helpers.ServerError(w, err)
	}
}

func (app *Application) GetFeedback(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if id == "" {
		helpers.NotFound(w)
		return
	}

	query := `
	SELECT id, name, email, subject, message, created_at
	FROM feedback
	WHERE id = $1`

	ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
	defer cancel()

	var f models.Feedback

	err := app.DB.QueryRowContext(ctx, query, id).Scan(
		&f.ID, &f.Name, &f.Email, &f.Subject, &f.Message, &f.CreatedAt,
	)

	if err != nil {
		switch {
		case errors.Is(err, sql.ErrNoRows):
			helpers.NotFound(w)
		default:
			helpers.ServerError(w, err)
		}
		return
	}

	err = helpers.WriteJSON(w, http.StatusOK, helpers.Envelope{"feedback": f}, nil)
	if err != nil {
		helpers.ServerError(w, err)
	}
}

func (app *Application) DeleteFeedback(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if id == "" {
		helpers.NotFound(w)
		return
	}

	query := `DELETE FROM feedback WHERE id = $1`

	ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
	defer cancel()

	result, err := app.DB.ExecContext(ctx, query, id)
	if err != nil {
		helpers.ServerError(w, err)
		return
	}

	rowsAffected, err := result.RowsAffected()
	if err != nil {
		helpers.ServerError(w, err)
		return
	}

	if rowsAffected == 0 {
		helpers.NotFound(w)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}
