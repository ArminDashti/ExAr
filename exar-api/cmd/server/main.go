package main

import (
	"log"
	"net/http"
	"os"

	"github.com/armin/expenses/backend/internal/auth"
	"github.com/armin/expenses/backend/internal/database"
	"github.com/armin/expenses/backend/internal/handlers"
	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
)

func main() {
	addr := envOr("ADDR", ":8080")
	databaseURL := envOr("DATABASE_URL", "postgres://exar:exar@localhost:5432/exar?sslmode=disable")

	db, err := database.Open(databaseURL)
	if err != nil {
		log.Fatalf("database: %v", err)
	}
	defer db.Close()

	r := gin.Default()
	r.Use(cors.Default())
	r.NoRoute(func(c *gin.Context) {
		c.JSON(http.StatusNotFound, gin.H{"error": "not found"})
	})

	h := handlers.New(db)
	api := r.Group("/exar/api/v1")
	{
		api.POST("/auth/login", h.Login)

		secured := api.Group("")
		secured.Use(auth.Middleware())
		{
			secured.GET("/persons", h.ListPersons)
			secured.GET("/shops", h.ListShops)
			secured.POST("/shop", h.CreateShop)
			secured.DELETE("/shop/:id", h.DeleteShop)
			secured.GET("/products", h.ListProducts)
			secured.POST("/product", h.CreateProduct)
			secured.DELETE("/product/:id", h.DeleteProduct)
			secured.GET("/items", h.ListItems)
			secured.GET("/item/:id", h.GetItem)
			secured.POST("/item", h.CreateItem)
			secured.DELETE("/item/:id", h.DeleteItem)
		}
	}

	log.Printf("listening on %s", addr)
	if err := r.Run(addr); err != nil {
		log.Fatal(err)
	}
}

func envOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
