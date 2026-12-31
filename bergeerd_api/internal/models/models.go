package models

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

// Branch is the restaurant's record: its contact details and the owner of its
// categories and menu items. There is one, the default; the collection dates
// from when the site had several locations.
type Branch struct {
	ID          primitive.ObjectID `json:"id"            bson:"_id"`
	Slug        string             `json:"slug"          bson:"slug"`
	Name        string             `json:"name"          bson:"name"`
	Theme       string             `json:"theme"         bson:"theme"`
	IsDefault   bool               `json:"is_default"    bson:"is_default"`
	IsActive    bool               `json:"is_active"     bson:"is_active"`
	Order       int                `json:"order"         bson:"order"`
	Address     string             `json:"address"       bson:"address"`
	Phone       string             `json:"phone"         bson:"phone"`
	Hours       string             `json:"hours"         bson:"hours"`
	MapURL      string             `json:"map_url"       bson:"map_url"`
	MapEmbedURL string             `json:"map_embed_url" bson:"map_embed_url"`
	Instagram   string             `json:"instagram"     bson:"instagram"`
	CreatedAt   time.Time          `json:"created_at"    bson:"created_at"`
	UpdatedAt   time.Time          `json:"updated_at"    bson:"updated_at"`
}

// PublicBranch is the part of the record the public website needs. Slug, name,
// theme and is_default are read by copies of the site published before 2027.
type PublicBranch struct {
	Slug        string `json:"slug"`
	Name        string `json:"name"`
	Theme       string `json:"theme"`
	IsDefault   bool   `json:"is_default"`
	Address     string `json:"address"`
	Phone       string `json:"phone"`
	Hours       string `json:"hours"`
	MapURL      string `json:"map_url"`
	MapEmbedURL string `json:"map_embed_url"`
	Instagram   string `json:"instagram"`
}

// Public returns the website-facing view of the branch.
func (b Branch) Public() PublicBranch {
	return PublicBranch{
		Slug: b.Slug, Name: b.Name, Theme: b.Theme, IsDefault: b.IsDefault,
		Address: b.Address, Phone: b.Phone, Hours: b.Hours,
		MapURL: b.MapURL, MapEmbedURL: b.MapEmbedURL, Instagram: b.Instagram,
	}
}

// Category groups menu items, e.g. burgers or drinks.
// `slug` is the key menu items reference (unique per branch record); `title` is the
// Persian section heading shown on the site.
type Category struct {
	ID        primitive.ObjectID `json:"id"         bson:"_id"`
	BranchID  primitive.ObjectID `json:"branch_id"  bson:"branch_id"`
	Slug      string             `json:"slug"       bson:"slug"`
	Title     string             `json:"title"      bson:"title"`
	Order     int                `json:"order"      bson:"order"`
	IsActive  bool               `json:"is_active"  bson:"is_active"`
	CreatedAt time.Time          `json:"created_at" bson:"created_at"`
	UpdatedAt time.Time          `json:"updated_at" bson:"updated_at"`
}

// CategoryInput is the payload for creating/updating a category. The order is
// not part of it: see OrderInput.
type CategoryInput struct {
	Slug     *string `json:"slug"`
	Title    *string `json:"title"`
	IsActive *bool   `json:"is_active"`
}

// OrderInput is the payload that puts categories, or the items of one
// category, in a new order: their ids, first to last.
type OrderInput struct {
	Category string   `json:"category"` // items only
	IDs      []string `json:"ids"`
}

// ItemLayer is one picture of the animation that takes a burger apart.
type ItemLayer struct {
	// Kind names the picture (bergeerd_menu/src/assets/web/layers/<kind>.webp).
	Kind string `json:"kind"  bson:"kind"`
	// Label is the text shown next to the layer; it may be empty.
	Label string `json:"label" bson:"label"`
}

// MenuItem is one dish or drink on the menu.
type MenuItem struct {
	ID          primitive.ObjectID `json:"id"          bson:"_id"`
	BranchID    primitive.ObjectID `json:"branch_id"   bson:"branch_id"`
	Name        string             `json:"name"        bson:"name"`
	Description string             `json:"description" bson:"description"`
	Price       string             `json:"price"       bson:"price"`
	ImageURL    string             `json:"image_url"   bson:"image_url"`
	ImageAlt    string             `json:"image_alt"   bson:"image_alt"`
	Category    string             `json:"category"    bson:"category"`
	// Layers of the animation, top to bottom, as chosen in the admin panel.
	// Without any, the website shows just the photo.
	Layers    []ItemLayer `json:"layers"      bson:"layers"`
	Order     int         `json:"order"       bson:"order"`
	IsActive  bool        `json:"is_active"   bson:"is_active"`
	CreatedAt time.Time   `json:"created_at"  bson:"created_at"`
	UpdatedAt time.Time   `json:"updated_at"  bson:"updated_at"`
}

// MenuItemInput is the payload for creating/updating a menu item. The order is
// not part of it: see OrderInput.
type MenuItemInput struct {
	Name        *string      `json:"name"`
	Description *string      `json:"description"`
	Price       *string      `json:"price"`
	ImageURL    *string      `json:"image_url"`
	ImageAlt    *string      `json:"image_alt"`
	Category    *string      `json:"category"`
	Layers      *[]ItemLayer `json:"layers"`
	IsActive    *bool        `json:"is_active"`
}

// MenuSection is one category of the public menu with its active items.
type MenuSection struct {
	Category string     `json:"category"`
	Title    string     `json:"title"`
	Order    int        `json:"order"`
	Items    []MenuItem `json:"items"`
}

// BranchMenu is the public payload: the contact details plus the menu.
type BranchMenu struct {
	Branch   PublicBranch  `json:"branch"`
	Sections []MenuSection `json:"sections"`
}

// Admin is the authenticated user for the admin panel.
type Admin struct {
	ID           primitive.ObjectID `json:"id"         bson:"_id"`
	Username     string             `json:"username"   bson:"username"`
	PasswordHash string             `json:"-"          bson:"password_hash"`
	CreatedAt    time.Time          `json:"created_at" bson:"created_at"`
	UpdatedAt    time.Time          `json:"updated_at" bson:"updated_at"`
}

// LoginRequest is the payload for POST /api/auth/login.
type LoginRequest struct {
	Username string `json:"username" binding:"required"`
	Password string `json:"password" binding:"required"`
}

// LoginResponse is returned after a successful login.
type LoginResponse struct {
	Token string `json:"token"`
	Admin struct {
		Username string `json:"username"`
	} `json:"admin"`
}
