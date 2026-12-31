package handler

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"

	"bergeerd-api/internal/httputil"
	"bergeerd-api/internal/models"
	"bergeerd-api/internal/service"
)

// MenuHandler exposes the public menu and menu item management.
type MenuHandler struct {
	menu     *service.MenuService
	branches *service.BranchService
}

// NewMenuHandler creates a MenuHandler.
func NewMenuHandler(menu *service.MenuService, branches *service.BranchService) *MenuHandler {
	return &MenuHandler{menu: menu, branches: branches}
}

// maxImageSize limits single image uploads to 10 MB.
const maxImageSize = 10 << 20

// Sections handles GET /api/menu: the menu alone, in the response shape the
// website used first.
func (h *MenuHandler) Sections(c *gin.Context) {
	ctx := c.Request.Context()
	b, err := h.branches.Default(ctx)
	if err != nil {
		fail(c, err, "branch")
		return
	}
	sections, err := h.menu.PublicMenu(ctx, b.ID)
	if err != nil {
		fail(c, err, "menu")
		return
	}
	httputil.OK(c, sections)
}

// Site handles GET /api/branches/:slug/menu: the contact details and the menu.
// The path dates from when there were several branches; copies of the website
// that are still open or cached request it as "default" or by the slug.
func (h *MenuHandler) Site(c *gin.Context) {
	ctx := c.Request.Context()
	b, err := h.branches.Default(ctx)
	if slug := c.Param("slug"); err == nil && slug != "default" && slug != b.Slug {
		err = service.ErrNotFound
	}
	if err != nil {
		fail(c, err, "branch")
		return
	}
	sections, err := h.menu.PublicMenu(ctx, b.ID)
	if err != nil {
		fail(c, err, "menu")
		return
	}
	httputil.OK(c, models.BranchMenu{Branch: b.Public(), Sections: sections})
}

// List handles GET /api/admin/menu.
func (h *MenuHandler) List(c *gin.Context) {
	ctx := c.Request.Context()
	b, err := h.branches.Default(ctx)
	if err != nil {
		fail(c, err, "branch")
		return
	}
	items, err := h.menu.List(ctx, b.ID)
	if err != nil {
		fail(c, err, "menu item")
		return
	}
	httputil.OK(c, items)
}

// Get handles GET /api/admin/menu/:id.
func (h *MenuHandler) Get(c *gin.Context) {
	item, err := h.menu.Get(c.Request.Context(), c.Param("id"))
	if err != nil {
		fail(c, err, "menu item")
		return
	}
	httputil.OK(c, item)
}

// Create handles POST /api/admin/menu.
func (h *MenuHandler) Create(c *gin.Context) {
	var in models.MenuItemInput
	if !bind(c, &in) {
		return
	}
	ctx := c.Request.Context()
	b, err := h.branches.Default(ctx)
	if err != nil {
		fail(c, err, "branch")
		return
	}
	item, err := h.menu.Create(ctx, b.ID, in)
	if err != nil {
		fail(c, err, "menu item")
		return
	}
	httputil.Created(c, item)
}

// Update handles PUT /api/admin/menu/:id.
func (h *MenuHandler) Update(c *gin.Context) {
	var in models.MenuItemInput
	if !bind(c, &in) {
		return
	}
	item, err := h.menu.Update(c.Request.Context(), c.Param("id"), in)
	if err != nil {
		fail(c, err, "menu item")
		return
	}
	httputil.OK(c, item)
}

// Reorder handles PUT /api/admin/menu/order.
func (h *MenuHandler) Reorder(c *gin.Context) {
	var in models.OrderInput
	if !bind(c, &in) {
		return
	}
	ctx := c.Request.Context()
	b, err := h.branches.Default(ctx)
	if err != nil {
		fail(c, err, "branch")
		return
	}
	items, err := h.menu.Reorder(ctx, b.ID, in.Category, in.IDs)
	if err != nil {
		fail(c, err, "menu item")
		return
	}
	httputil.OK(c, items)
}

// Delete handles DELETE /api/admin/menu/:id.
func (h *MenuHandler) Delete(c *gin.Context) {
	if err := h.menu.Delete(c.Request.Context(), c.Param("id")); err != nil {
		fail(c, err, "menu item")
		return
	}
	deleted(c)
}

// UploadImage handles POST /api/admin/upload (multipart field "image") and
// returns the stored image's public URL.
func (h *MenuHandler) UploadImage(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxImageSize)

	file, header, err := c.Request.FormFile("image")
	if err != nil {
		httputil.Error(c, httputil.NewAPIError(http.StatusBadRequest, "image file is required (field name 'image', max 10MB)"))
		return
	}
	defer file.Close()

	ct := header.Header.Get("Content-Type")
	if !strings.HasPrefix(ct, "image/") {
		httputil.Error(c, httputil.NewAPIError(http.StatusBadRequest, "file must be an image"))
		return
	}

	res, err := h.menu.UploadImage(c.Request.Context(), file, header.Size, header.Filename, ct)
	if err != nil {
		fail(c, err, "image")
		return
	}
	httputil.Created(c, gin.H{
		"url":       res.URL,
		"object":    res.Object,
		"size":      res.Size,
		"mime_type": res.MimeType,
	})
}
