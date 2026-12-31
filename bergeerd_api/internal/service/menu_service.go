package service

import (
	"context"
	"io"
	"log"
	"strings"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"

	"bergeerd-api/internal/models"
	"bergeerd-api/internal/repository"
	"bergeerd-api/internal/storage"
	"bergeerd-api/internal/validation"
)

// MenuService manages menu items and their photos.
type MenuService struct {
	repo   *repository.MenuItemRepo
	images ImageStore
	cats   *CategoryService
}

// NewMenuService wires the service with its dependencies.
func NewMenuService(repo *repository.MenuItemRepo, images ImageStore, cats *CategoryService) *MenuService {
	return &MenuService{repo: repo, images: images, cats: cats}
}

// List returns every item of a branch, including inactive ones (admin view).
func (s *MenuService) List(ctx context.Context, branchID primitive.ObjectID) ([]models.MenuItem, error) {
	return s.repo.List(ctx, branchID)
}

// PublicMenu returns a branch's visible menu: active categories in order,
// each with its active items in order. Empty categories are left out.
func (s *MenuService) PublicMenu(ctx context.Context, branchID primitive.ObjectID) ([]models.MenuSection, error) {
	cats, err := s.cats.List(ctx, branchID)
	if err != nil {
		return nil, err
	}
	items, err := s.repo.ListActive(ctx, branchID)
	if err != nil {
		return nil, err
	}
	byCategory := map[string][]models.MenuItem{}
	for _, it := range items {
		byCategory[it.Category] = append(byCategory[it.Category], it)
	}
	sections := []models.MenuSection{}
	for _, c := range cats {
		if !c.IsActive || len(byCategory[c.Slug]) == 0 {
			continue
		}
		title := c.Title
		if title == "" {
			title = c.Slug
		}
		sections = append(sections, models.MenuSection{
			Category: c.Slug, Title: title, Order: c.Order, Items: byCategory[c.Slug],
		})
	}
	return sections, nil
}

// Get returns a single item by id.
func (s *MenuService) Get(ctx context.Context, id string) (models.MenuItem, error) {
	item, err := s.repo.Get(ctx, id)
	return item, notFound(err)
}

// Create validates and inserts a new item, as the last one of its category.
func (s *MenuService) Create(ctx context.Context, branchID primitive.ObjectID, in models.MenuItemInput) (models.MenuItem, error) {
	if err := validation.ValidateMenuItemInput(in, true); err != nil {
		return models.MenuItem{}, err
	}
	if err := s.checkCategory(ctx, branchID, trimmed(in.Category)); err != nil {
		return models.MenuItem{}, err
	}
	order, err := s.nextOrder(ctx, branchID, trimmed(in.Category))
	if err != nil {
		return models.MenuItem{}, err
	}
	item := models.MenuItem{
		BranchID:    branchID,
		Name:        trimmed(in.Name),
		Description: trimmed(in.Description),
		Price:       trimmed(in.Price),
		ImageURL:    trimmed(in.ImageURL),
		ImageAlt:    trimmed(in.ImageAlt),
		Category:    trimmed(in.Category),
		Layers:      cleanLayers(in.Layers),
		Order:       order,
		IsActive:    boolOr(in.IsActive, true),
	}
	if err := s.repo.Create(ctx, &item); err != nil {
		return models.MenuItem{}, err
	}
	return item, nil
}

// Update applies a partial update. The item stays in its branch; moved to
// another category, it becomes the last one there. A replaced photo is deleted
// from storage once no other item uses it.
func (s *MenuService) Update(ctx context.Context, id string, in models.MenuItemInput) (models.MenuItem, error) {
	if err := validation.ValidateMenuItemInput(in, false); err != nil {
		return models.MenuItem{}, err
	}
	existing, err := s.Get(ctx, id)
	if err != nil {
		return models.MenuItem{}, err
	}
	set := bson.M{}
	moved := in.Category != nil && trimmed(in.Category) != existing.Category
	if moved {
		if err := s.checkCategory(ctx, existing.BranchID, trimmed(in.Category)); err != nil {
			return models.MenuItem{}, err
		}
		if set["order"], err = s.nextOrder(ctx, existing.BranchID, trimmed(in.Category)); err != nil {
			return models.MenuItem{}, err
		}
	}
	for field, p := range map[string]*string{
		"name": in.Name, "description": in.Description, "price": in.Price,
		"image_url": in.ImageURL, "image_alt": in.ImageAlt, "category": in.Category,
	} {
		if p != nil {
			set[field] = trimmed(p)
		}
	}
	if in.Layers != nil {
		set["layers"] = cleanLayers(in.Layers)
	}
	if in.IsActive != nil {
		set["is_active"] = *in.IsActive
	}
	if err := s.repo.Update(ctx, id, set); err != nil {
		return models.MenuItem{}, notFound(err)
	}
	if in.ImageURL != nil && trimmed(in.ImageURL) != existing.ImageURL {
		s.releaseImage(ctx, existing.ImageURL)
	}
	if moved {
		s.closeGap(ctx, existing.BranchID, existing.Category)
	}
	return s.Get(ctx, id)
}

// Reorder puts the items of a category in the order of ids and returns the
// whole menu (admin view).
func (s *MenuService) Reorder(ctx context.Context, branchID primitive.ObjectID, category string, ids []string) ([]models.MenuItem, error) {
	if err := s.arrange(ctx, branchID, category, ids); err != nil {
		return nil, err
	}
	return s.List(ctx, branchID)
}

// Delete removes an item, and its photo once no other item uses it.
func (s *MenuService) Delete(ctx context.Context, id string) error {
	item, err := s.Get(ctx, id)
	if err != nil {
		return err
	}
	if err := s.repo.Delete(ctx, id); err != nil {
		return notFound(err)
	}
	s.releaseImage(ctx, item.ImageURL)
	s.closeGap(ctx, item.BranchID, item.Category)
	return nil
}

// UploadImage stores an image and returns its public URL.
func (s *MenuService) UploadImage(ctx context.Context, r io.Reader, size int64, name, contentType string) (storage.UploadResult, error) {
	if size <= 0 {
		return storage.UploadResult{}, ErrInvalidImage
	}
	return s.images.UploadImage(ctx, r, size, name, contentType)
}

// Count returns the number of items in a branch.
func (s *MenuService) Count(ctx context.Context, branchID primitive.ObjectID) (int64, error) {
	return s.repo.Count(ctx, branchID)
}

// Seed inserts the given items into a branch (used on first run).
func (s *MenuService) Seed(ctx context.Context, branchID primitive.ObjectID, items []models.MenuItem) error {
	for i := range items {
		items[i].BranchID = branchID
	}
	return s.repo.InsertMany(ctx, items)
}

// checkCategory rejects category slugs that do not exist in the branch.
func (s *MenuService) checkCategory(ctx context.Context, branchID primitive.ObjectID, slug string) error {
	ok, err := s.cats.Exists(ctx, branchID, slug)
	if err != nil {
		return err
	}
	if !ok {
		return validation.NewFieldError("category", "unknown category; create it first in the Categories page")
	}
	return nil
}

// arrange numbers the items of a category 1, 2, 3…, the given ids first.
func (s *MenuService) arrange(ctx context.Context, branchID primitive.ObjectID, category string, ids []string) error {
	items, err := s.repo.ListCategory(ctx, branchID, category)
	if err != nil {
		return err
	}
	current := make([]primitive.ObjectID, len(items))
	for i, it := range items {
		current[i] = it.ID
	}
	return s.repo.Arrange(ctx, reordered(current, ids))
}

// closeGap renumbers a category that an item has left. Failures are only
// logged: a gap does not change what the website shows.
func (s *MenuService) closeGap(ctx context.Context, branchID primitive.ObjectID, category string) {
	if err := s.arrange(ctx, branchID, category, nil); err != nil {
		log.Printf("renumber %s: %v", category, err)
	}
}

// nextOrder is the number that puts an item after all others of a category.
func (s *MenuService) nextOrder(ctx context.Context, branchID primitive.ObjectID, category string) (int, error) {
	items, err := s.repo.ListCategory(ctx, branchID, category)
	if err != nil || len(items) == 0 {
		return 1, err
	}
	return items[len(items)-1].Order + 1, nil
}

// cleanLayers trims the labels; the result is never nil, so that "no layers"
// is stored and sent as an empty list.
func cleanLayers(in *[]models.ItemLayer) []models.ItemLayer {
	out := []models.ItemLayer{}
	if in != nil {
		for _, l := range *in {
			out = append(out, models.ItemLayer{Kind: l.Kind, Label: strings.TrimSpace(l.Label)})
		}
	}
	return out
}

// releaseImage deletes a photo from storage when no item references it any
// more. Failures are logged, never returned: the database change succeeded
// and an orphaned object is harmless.
func (s *MenuService) releaseImage(ctx context.Context, url string) {
	if url == "" {
		return
	}
	n, err := s.repo.CountWithImage(ctx, url)
	if err == nil && n == 0 {
		err = s.images.DeleteByURL(ctx, url)
	}
	if err != nil {
		log.Printf("release image %s: %v", url, err)
	}
}
