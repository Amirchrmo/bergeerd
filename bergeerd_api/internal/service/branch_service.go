package service

import (
	"context"

	"bergeerd-api/internal/models"
	"bergeerd-api/internal/repository"
)

// DefaultTheme is the design key stored on the restaurant's record.
const DefaultTheme = "ember"

// BranchService gives access to the restaurant's record.
type BranchService struct {
	repo *repository.BranchRepo
}

// NewBranchService wires the service with its repository.
func NewBranchService(repo *repository.BranchRepo) *BranchService {
	return &BranchService{repo: repo}
}

// Default returns the record the website and the admin panel work on.
func (s *BranchService) Default(ctx context.Context) (models.Branch, error) {
	b, err := s.repo.FindDefault(ctx)
	return b, notFound(err)
}
