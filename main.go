package main

import (
	"log"
	"net/http"

	"github.com/TuAmor-XD/feedback-api-t2/internal/handlers"
	"github.com/TuAmor-XD/feedback-api-t2/internal/routes"
)

func main() {
	dsn := "postgres://postgres:5502@localhost:5432/feedback_db?sslmode=disable"

	db, err := routes.ConfigureDB(dsn)
	if err != nil {
		log.Fatalf("cannot open database: %v", err)
	}
	defer db.Close()

	app := &handlers.Application{DB: db}
	router := routes.NewRouter(app)
	router.SetupRoutes()
	router.LogRoutes()

	err = http.ListenAndServe(":4000", router.GetMux())
	log.Fatal(err)
}
