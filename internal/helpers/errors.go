package helpers

import (
	"log"
	"net/http"
)

func ServerError(w http.ResponseWriter, err error) {
	log.Printf("ERROR: %v", err)
	WriteJSON(w, http.StatusInternalServerError, Envelope{
		"error": "the server encountered a problem and could not process your request",
	}, nil)
}

func NotFound(w http.ResponseWriter) {
	WriteJSON(w, http.StatusNotFound, Envelope{
		"error": "the requested resource could not be found",
	}, nil)
}

func BadRequest(w http.ResponseWriter, msg string) {
	WriteJSON(w, http.StatusBadRequest, Envelope{"error": msg}, nil)
}

func FailedValidation(w http.ResponseWriter, errors map[string]string) {
	WriteJSON(w, http.StatusUnprocessableEntity, Envelope{"errors": errors}, nil)
}

func MethodNotAllowed(w http.ResponseWriter) {
	WriteJSON(w, http.StatusMethodNotAllowed, Envelope{
		"error": "method not allowed",
	}, nil)
}
