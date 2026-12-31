package service

import (
	"context"
	"errors"
	"log"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"

	"bergeerd-api/internal/models"
	"bergeerd-api/internal/repository"
	"bergeerd-api/internal/validation"
)

// CategoryService manages a branch's menu categories.
type CategoryService struct {
	repo *repository.CategoryRepo
}

// NewCategoryService wires the service with its repository.
func NewCategoryService(repo *repository.CategoryRepo) *CategoryService {
	return &CategoryService{repo: repo}
}

var errDuplicateCategory = validation.NewFieldError("slug", "a category with this slug already exists")

// List returns a branch's categories in display order.
func (s *CategoryService) List(ctx context.Context, branchID primitive.ObjectID) ([]models.Category, error) {
	return s.repo.List(ctx, branchID)
}

// Get returns a single category by id.
func (s *CategoryService) Get(ctx context.Context, id string) (models.Category, error) {
	cat, err := s.repo.Get(ctx, id)
	return cat, notFound(err)
}

// Exists reports whether the branch has a category with this slug.
func (s *CategoryService) Exists(ctx context.Context, branchID primitive.ObjectID, slug string) (bool, error) {
	_, err := s.repo.FindBySlug(ctx, branchID, slug)
	if errors.Is(err, repository.ErrNotFound) {
		return false, nil
	}
	return err == nil, err
}

// Create validates and inserts a new category, as the last one of the branch.
func (s *CategoryService) Create(ctx context.Context, branchID primitive.ObjectID, in models.CategoryInput) (models.Category, error) {
	if err := validation.ValidateCategoryInput(in, true); err != nil {
		return models.Category{}, err
	}
	order, err := s.nextOrder(ctx, branchID)
	if err != nil {
		return models.Category{}, err
	}
	cat := models.Category{
		BranchID: branchID,
		Slug:     trimmed(in.Slug),
		Title:    trimmed(in.Title),
		Order:    order,
		IsActive: boolOr(in.IsActive, true),
	}
	if err := s.repo.Create(ctx, &cat); err != nil {
		if mongo.IsDuplicateKeyError(err) {
			return models.Category{}, errDuplicateCategory
		}
		return models.Category{}, err
	}
	return cat, nil
}

// Update applies a partial update to a category. Menu items reference
// categories by slug, so renaming a slug detaches its items (the admin panel
// warns about this).
func (s *CategoryService) Update(ctx context.Context, id string, in models.CategoryInput) (models.Category, error) {
	if err := validation.ValidateCategoryInput(in, false); err != nil {
		return models.Category{}, err
	}
	set := bson.M{}
	if in.Slug != nil {
		set["slug"] = trimmed(in.Slug)
	}
	if in.Title != nil {
		set["title"] = trimmed(in.Title)
	}
	if in.IsActive != nil {
		set["is_active"] = *in.IsActive
	}
	if err := s.repo.Update(ctx, id, set); err != nil {
		if mongo.IsDuplicateKeyError(err) {
			return models.Category{}, errDuplicateCategory
		}
		return models.Category{}, notFound(err)
	}
	return s.Get(ctx, id)
}

// Delete removes a category. Its items stay in the database but are no
// longer shown until they are moved to another category.
func (s *CategoryService) Delete(ctx context.Context, id string) error {
	cat, err := s.Get(ctx, id)
	if err != nil {
		return err
	}
	if err := s.repo.Delete(ctx, id); err != nil {
		return notFound(err)
	}
	// Close the gap in the numbers. The category is gone either way, and a gap
	// does not change what the website shows.
	if err := s.arrange(ctx, cat.BranchID, nil); err != nil {
		log.Printf("renumber categories: %v", err)
	}
	return nil
}

// Reorder puts the branch's categories in the order of ids and returns them.
func (s *CategoryService) Reorder(ctx context.Context, branchID primitive.ObjectID, ids []string) ([]models.Category, error) {
	if err := s.arrange(ctx, branchID, ids); err != nil {
		return nil, err
	}
	return s.List(ctx, branchID)
}

// arrange numbers the categories 1, 2, 3…, the given ids first.
func (s *CategoryService) arrange(ctx context.Context, branchID primitive.ObjectID, ids []string) error {
	cats, err := s.repo.List(ctx, branchID)
	if err != nil {
		return err
	}
	current := make([]primitive.ObjectID, len(cats))
	for i, c := range cats {
		current[i] = c.ID
	}
	return s.repo.Arrange(ctx, reordered(current, ids))
}

// nextOrder is the number that puts a category after all the others.
func (s *CategoryService) nextOrder(ctx context.Context, branchID primitive.ObjectID) (int, error) {
	cats, err := s.repo.List(ctx, branchID)
	if err != nil || len(cats) == 0 {
		return 1, err
	}
	return cats[len(cats)-1].Order + 1, nil
}

// SeedIfEmpty inserts the given categories when the branch has none.
func (s *CategoryService) SeedIfEmpty(ctx context.Context, branchID primitive.ObjectID, cats []models.Category) error {
	n, err := s.repo.Count(ctx, branchID)
	if err != nil || n > 0 {
		return err
	}
	return s.repo.InsertMany(ctx, withBranch(cats, branchID))
}

// withBranch returns fresh copies of cats that belong to branchID.
func withBranch(cats []models.Category, branchID primitive.ObjectID) []models.Category {
	out := make([]models.Category, len(cats))
	for i, c := range cats {
		out[i] = models.Category{
			BranchID: branchID, Slug: c.Slug, Title: c.Title, Order: c.Order, IsActive: c.IsActive,
		}
	}
	return out
}
