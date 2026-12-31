// Package service holds the business rules: validation, menu grouping and
// image lifecycle.
package service

import (
	"context"
	"errors"
	"io"
	"strings"

	"go.mongodb.org/mongo-driver/bson/primitive"

	"bergeerd-api/internal/repository"
	"bergeerd-api/internal/storage"
)

// Errors returned by the service layer.
var (
	ErrNotFound     = errors.New("not found")
	ErrInvalidImage = errors.New("invalid image file")
)

// ImageStore keeps menu photos (MinIO in production).
type ImageStore interface {
	UploadImage(ctx context.Context, r io.Reader, size int64, name, contentType string) (storage.UploadResult, error)
	DeleteByURL(ctx context.Context, url string) error
}

// notFound maps the repository's not-found error to the service's.
func notFound(err error) error {
	if errors.Is(err, repository.ErrNotFound) {
		return ErrNotFound
	}
	return err
}

// reordered puts the wanted ids first, in that order. What the caller did not
// list (added meanwhile by someone else) follows as it was; ids that are
// unknown or repeated are left out.
func reordered(current []primitive.ObjectID, wanted []string) []primitive.ObjectID {
	left := make(map[primitive.ObjectID]bool, len(current))
	for _, id := range current {
		left[id] = true
	}
	out := make([]primitive.ObjectID, 0, len(current))
	take := func(id primitive.ObjectID) {
		if left[id] {
			delete(left, id)
			out = append(out, id)
		}
	}
	for _, hex := range wanted {
		if id, err := primitive.ObjectIDFromHex(hex); err == nil {
			take(id)
		}
	}
	for _, id := range current {
		take(id)
	}
	return out
}

func trimmed(p *string) string {
	if p == nil {
		return ""
	}
	return strings.TrimSpace(*p)
}

func boolOr(p *bool, def bool) bool {
	if p == nil {
		return def
	}
	return *p
}
