package repository

import (
	"context"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"

	"bergeerd-api/internal/models"
)

// BranchRepo persists restaurant branches.
type BranchRepo struct {
	docs[models.Branch]
}

// NewBranchRepo returns a repository backed by the given database.
func NewBranchRepo(db *mongo.Database) *BranchRepo {
	return &BranchRepo{docs[models.Branch]{db.Collection("branches")}}
}

// EnsureIndexes makes slugs unique and allows at most one default branch.
func (r *BranchRepo) EnsureIndexes(ctx context.Context) error {
	_, err := r.col.Indexes().CreateMany(ctx, []mongo.IndexModel{
		{Keys: bson.D{{Key: "slug", Value: 1}}, Options: options.Index().SetUnique(true)},
		{
			Keys: bson.D{{Key: "is_default", Value: 1}},
			Options: options.Index().SetUnique(true).
				SetPartialFilterExpression(bson.M{"is_default": true}),
		},
	})
	return err
}

// FindDefault returns the default branch.
func (r *BranchRepo) FindDefault(ctx context.Context) (models.Branch, error) {
	return r.findOne(ctx, bson.M{"is_default": true})
}

// Create inserts a new branch.
func (r *BranchRepo) Create(ctx context.Context, b *models.Branch) error {
	stamp(&b.ID, &b.CreatedAt, &b.UpdatedAt)
	_, err := r.col.InsertOne(ctx, b)
	return err
}
