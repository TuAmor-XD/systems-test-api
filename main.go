package main

import (
	"context"
	"database/sql"
	"log"
	"net/http"
	"time"

	"github.com/TuAmor-XD/feedback-api-t2/internal/handlers"
	_ "github.com/lib/pq"
)

type application struct {
	db *sql.DB
}

func main() {
	dsn := "postgres://postgres:5502@localhost:5432/feedback_db?sslmode=disable"

	db, err := openDB(dsn)
	if err != nil {
		log.Fatalf("cannot open database: %v", err)
	}
	defer db.Close()
	app := &handlers.Application{DB: db}

	mux := http.NewServeMux()

	mux.HandleFunc("OPTIONS /feedback", corsHandler)
	mux.HandleFunc("OPTIONS /feedback/{id}", corsHandler)

	mux.HandleFunc("POST /feedback", withCORS(app.CreateFeedback))
	mux.HandleFunc("GET /feedback", withCORS(app.ListFeedback))
	mux.HandleFunc("GET /feedback/{id}", withCORS(app.GetFeedback))
	mux.HandleFunc("DELETE /feedback/{id}", withCORS(app.DeleteFeedback))

	log.Println("Starting server on :4000")
	log.Println()
	log.Println("  POST   /feedback        — submit a new feedback entry")
	log.Println("  GET    /feedback        — list all feedback (newest first)")
	log.Println("  GET    /feedback/{id}   — get a single feedback entry")
	log.Println("  DELETE /feedback/{id}   — delete a feedback entry")

	err = http.ListenAndServe(":4000", mux)
	log.Fatal(err)
}
func openDB(dsn string) (*sql.DB, error) {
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
func withCORS(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		next(w, r)
	}
}

func corsHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
	w.WriteHeader(http.StatusNoContent)
}
