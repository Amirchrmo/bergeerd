package service_test

// Integration tests against a real MongoDB. They create and drop a throwaway
// database; run with e.g.
//
//	BERGEERD_TEST_MONGO_URI=mongodb://localhost:27017 go test ./...

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"slices"
	"strings"
	"testing"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"

	"bergeerd-api/internal/database"
	"bergeerd-api/internal/models"
	"bergeerd-api/internal/repository"
	"bergeerd-api/internal/seeder"
	"bergeerd-api/internal/service"
	"bergeerd-api/internal/storage"
	"bergeerd-api/internal/validation"
)

type fakeImages struct{ deleted []string }

func (f *fakeImages) UploadImage(_ context.Context, _ io.Reader, _ int64, name, _ string) (storage.UploadResult, error) {
	return storage.UploadResult{URL: "https://img.test/" + name}, nil
}

func (f *fakeImages) DeleteByURL(_ context.Context, url string) error {
	f.deleted = append(f.deleted, url)
	return nil
}

type env struct {
	ctx      context.Context
	db       *mongo.Database
	images   *fakeImages
	cats     *service.CategoryService
	menu     *service.MenuService
	branches *service.BranchService
}

func newEnv(t *testing.T) *env {
	t.Helper()
	uri := os.Getenv("BERGEERD_TEST_MONGO_URI")
	if uri == "" {
		t.Skip("set BERGEERD_TEST_MONGO_URI (e.g. mongodb://localhost:27017) to run")
	}
	db, err := database.ConnectMongo(uri, fmt.Sprintf("bergeerd_test_%d", time.Now().UnixNano()))
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	t.Cleanup(func() {
		_ = db.Drop(ctx)
		_ = db.Client().Disconnect(ctx)
	})
	images := &fakeImages{}
	cats := service.NewCategoryService(repository.NewCategoryRepo(db))
	menu := service.NewMenuService(repository.NewMenuItemRepo(db), images, cats)
	return &env{
		ctx: ctx, db: db, images: images, cats: cats, menu: menu,
		branches: service.NewBranchService(repository.NewBranchRepo(db)),
	}
}

// migrate runs the startup sequence of cmd/api: migration, then indexes.
func (e *env) migrate(t *testing.T) models.Branch {
	t.Helper()
	def, err := repository.MigrateToBranches(e.ctx, e.db, seeder.DefaultBranch())
	if err != nil {
		t.Fatal(err)
	}
	for _, ensure := range []func(context.Context) error{
		repository.NewBranchRepo(e.db).EnsureIndexes,
		repository.NewCategoryRepo(e.db).EnsureIndexes,
		repository.NewMenuItemRepo(e.db).EnsureIndexes,
	} {
		if err := ensure(e.ctx); err != nil {
			t.Fatal(err)
		}
	}
	return def
}

func ptr[T any](v T) *T { return &v }

// must unwraps (value, error) results; a panic fails the test with a trace.
func must[T any](v T, err error) T {
	if err != nil {
		panic(err)
	}
	return v
}

func isValidation(err error) bool { return validation.AsValidationError(err) != nil }

// TestMigrationKeepsExistingMenu starts from the pre-branch production schema
// (no branch_id anywhere, global unique category slug) and checks the menu is
// still served unchanged by the default branch.
func TestMigrationKeepsExistingMenu(t *testing.T) {
	e := newEnv(t)
	now := time.Now().UTC()
	cats := e.db.Collection("categories")
	items := e.db.Collection("menu_items")
	_, err := cats.Indexes().CreateMany(e.ctx, []mongo.IndexModel{
		{Keys: bson.D{{Key: "slug", Value: 1}}, Options: options.Index().SetUnique(true)},
		{Keys: bson.D{{Key: "order", Value: 1}, {Key: "_id", Value: 1}}},
	})
	if err != nil {
		t.Fatal(err)
	}
	_, err = items.Indexes().CreateMany(e.ctx, []mongo.IndexModel{
		{Keys: bson.D{{Key: "category", Value: 1}, {Key: "order", Value: 1}, {Key: "_id", Value: 1}}},
		{Keys: bson.D{{Key: "is_active", Value: 1}}},
	})
	if err != nil {
		t.Fatal(err)
	}
	must(cats.InsertMany(e.ctx, []any{
		bson.M{"slug": "drinks", "title": "نوشیدنی‌ها", "order": 2, "is_active": true, "created_at": now, "updated_at": now},
		bson.M{"slug": "burgers", "title": "برگرها", "order": 1, "is_active": true, "created_at": now, "updated_at": now},
	}))
	must(items.InsertMany(e.ctx, []any{
		bson.M{"name": "کولا", "price": "۸۵", "category": "drinks", "order": 1, "is_active": true, "created_at": now},
		bson.M{"name": "چیز", "price": "۶۶۰", "category": "burgers", "order": 2, "is_active": true, "created_at": now},
		bson.M{"name": "کلاسیک", "price": "۵۹۰", "category": "burgers", "order": 1, "is_active": true, "created_at": now},
		bson.M{"name": "پنهان", "price": "۱", "category": "burgers", "order": 0, "is_active": false, "created_at": now},
	}))

	def := e.migrate(t)
	if again := e.migrate(t); again.ID != def.ID {
		t.Fatalf("second migration created another default branch")
	}
	if n := must(e.db.Collection("branches").CountDocuments(e.ctx, bson.M{})); n != 1 {
		t.Fatalf("branches = %d, want 1", n)
	}
	if !def.IsDefault || !def.IsActive || def.Slug != "ardabil" || def.Theme != service.DefaultTheme {
		t.Fatalf("unexpected default branch %+v", def)
	}
	for _, col := range []*mongo.Collection{cats, items} {
		if n := must(col.CountDocuments(e.ctx, bson.M{"branch_id": bson.M{"$ne": def.ID}})); n != 0 {
			t.Fatalf("%s: %d documents not assigned to the default branch", col.Name(), n)
		}
	}

	sections := must(e.menu.PublicMenu(e.ctx, def.ID))
	var got []string
	for _, s := range sections {
		for _, it := range s.Items {
			got = append(got, s.Category+"/"+it.Name)
		}
	}
	want := []string{"burgers/کلاسیک", "burgers/چیز", "drinks/کولا"}
	if !slices.Equal(got, want) {
		t.Fatalf("public menu = %v, want %v", got, want)
	}
}

// TestFormerBranchIsNeverServed covers a restored old backup, which holds a
// second location (Tehran) with its own copy of the menu and shared photos.
func TestFormerBranchIsNeverServed(t *testing.T) {
	e := newEnv(t)
	def := e.migrate(t)
	tehran := models.Branch{Slug: "tehran", Name: "تهران", Theme: "paper", IsActive: true}
	if err := repository.NewBranchRepo(e.db).Create(e.ctx, &tehran); err != nil {
		t.Fatal(err)
	}
	add := func(branch models.Branch, price string) models.MenuItem {
		must(e.cats.Create(e.ctx, branch.ID, models.CategoryInput{Slug: ptr("burgers"), Title: ptr("برگرها")}))
		return must(e.menu.Create(e.ctx, branch.ID, models.MenuItemInput{
			Name: ptr("کلاسیک"), Price: ptr(price), Category: ptr("burgers"), ImageURL: ptr("https://img.test/classic.jpg"),
		}))
	}
	add(tehran, "۷۴۰")
	classic := add(def, "۶۹۰")

	if again := e.migrate(t); again.ID != def.ID || must(e.branches.Default(e.ctx)).ID != def.ID {
		t.Fatal("the site must stay on the original record")
	}
	sections := must(e.menu.PublicMenu(e.ctx, def.ID))
	if len(sections) != 1 || len(sections[0].Items) != 1 || sections[0].Items[0].Price != "۶۹۰" {
		t.Fatalf("public menu = %+v, want only the restaurant's own item", sections)
	}

	// Tehran's items still use the photo, so it must stay in storage.
	if err := e.menu.Delete(e.ctx, classic.ID.Hex()); err != nil {
		t.Fatal(err)
	}
	if len(e.images.deleted) != 0 {
		t.Fatalf("deleted a photo that is still referenced: %v", e.images.deleted)
	}
}

func TestMenuRules(t *testing.T) {
	e := newEnv(t)
	def := e.migrate(t)
	if err := e.cats.SeedIfEmpty(e.ctx, def.ID, seeder.DefaultCategories()); err != nil {
		t.Fatal(err)
	}
	if _, err := e.cats.Create(e.ctx, def.ID, models.CategoryInput{Slug: ptr("burgers"), Title: ptr("x")}); !isValidation(err) {
		t.Fatalf("duplicate category: err = %v, want validation error", err)
	}
	if _, err := e.menu.Create(e.ctx, def.ID, models.MenuItemInput{Name: ptr("x"), Price: ptr("۱"), Category: ptr("nope")}); !isValidation(err) {
		t.Fatalf("unknown category: err = %v, want validation error", err)
	}

	item := must(e.menu.Create(e.ctx, def.ID, models.MenuItemInput{
		Name: ptr("کولا"), Price: ptr("۸۵"), Category: ptr("drinks"), ImageURL: ptr("https://img.test/old.jpg"),
	}))
	got := must(e.menu.Update(e.ctx, item.ID.Hex(), models.MenuItemInput{Price: ptr("۹۵"), ImageURL: ptr("https://img.test/new.jpg")}))
	if got.Price != "۹۵" || got.Name != "کولا" {
		t.Fatalf("partial update = %+v", got)
	}
	if !slices.Equal(e.images.deleted, []string{"https://img.test/old.jpg"}) {
		t.Fatalf("deleted = %v, want the replaced photo", e.images.deleted)
	}
	if _, err := e.menu.Get(e.ctx, "not-an-id"); !errors.Is(err, service.ErrNotFound) {
		t.Fatalf("malformed id: err = %v", err)
	}
}

// names lists the items of a category with their numbers, in display order.
func (e *env) names(branch models.Branch, category string) []string {
	out := []string{}
	for _, it := range must(e.menu.List(e.ctx, branch.ID)) {
		if it.Category == category {
			out = append(out, fmt.Sprintf("%d %s", it.Order, it.Name))
		}
	}
	return out
}

func TestItemOrder(t *testing.T) {
	e := newEnv(t)
	def := e.migrate(t)
	if err := e.cats.SeedIfEmpty(e.ctx, def.ID, seeder.DefaultCategories()); err != nil {
		t.Fatal(err)
	}
	add := func(name, category string) string {
		it := must(e.menu.Create(e.ctx, def.ID, models.MenuItemInput{Name: ptr(name), Price: ptr("۱"), Category: ptr(category)}))
		return it.ID.Hex()
	}
	check := func(step, category string, want ...string) {
		t.Helper()
		if got := e.names(def, category); !slices.Equal(got, want) {
			t.Fatalf("%s: %s = %v, want %v", step, category, got, want)
		}
	}

	a, b, c := add("a", "burgers"), add("b", "burgers"), add("c", "burgers")
	x := add("x", "drinks")
	check("a new item goes last", "burgers", "1 a", "2 b", "3 c")
	check("each category counts from 1", "drinks", "1 x")

	must(e.menu.Reorder(e.ctx, def.ID, "burgers", []string{c, a, b}))
	check("reorder", "burgers", "1 c", "2 a", "3 b")

	// Another panel does not know about c yet, and still lists a deleted item
	// and one that is in another category.
	must(e.menu.Reorder(e.ctx, def.ID, "burgers", []string{b, "gone", x, a, b}))
	check("reorder with an outdated list", "burgers", "1 b", "2 a", "3 c")
	check("other categories are left alone", "drinks", "1 x")

	must(e.menu.Update(e.ctx, b, models.MenuItemInput{Category: ptr("drinks")}))
	check("the old category closes the gap", "burgers", "1 a", "2 c")
	check("a moved item goes last", "drinks", "1 x", "2 b")

	must(e.menu.Update(e.ctx, a, models.MenuItemInput{Category: ptr("burgers"), Price: ptr("۲")}))
	check("an edit keeps the place", "burgers", "1 a", "2 c")

	if err := e.menu.Delete(e.ctx, a); err != nil {
		t.Fatal(err)
	}
	check("delete closes the gap", "burgers", "1 c")
}

func TestCategoryOrder(t *testing.T) {
	e := newEnv(t)
	def := e.migrate(t)
	add := func(slug string) string {
		return must(e.cats.Create(e.ctx, def.ID, models.CategoryInput{Slug: ptr(slug), Title: ptr(slug)})).ID.Hex()
	}
	check := func(step string, cats []models.Category, want ...string) {
		t.Helper()
		got := []string{}
		for _, c := range cats {
			got = append(got, fmt.Sprintf("%d %s", c.Order, c.Slug))
		}
		if !slices.Equal(got, want) {
			t.Fatalf("%s: %v, want %v", step, got, want)
		}
	}
	a, _, c := add("a"), add("b"), add("c")
	check("a new category goes last", must(e.cats.List(e.ctx, def.ID)), "1 a", "2 b", "3 c")
	check("reorder", must(e.cats.Reorder(e.ctx, def.ID, []string{c, a})), "1 c", "2 a", "3 b")
	if err := e.cats.Delete(e.ctx, c); err != nil {
		t.Fatal(err)
	}
	check("delete closes the gap", must(e.cats.List(e.ctx, def.ID)), "1 a", "2 b")
}

func TestLayers(t *testing.T) {
	e := newEnv(t)
	def := e.migrate(t)
	must(e.cats.Create(e.ctx, def.ID, models.CategoryInput{Slug: ptr("burgers"), Title: ptr("برگرها")}))
	in := models.MenuItemInput{Name: ptr("x"), Price: ptr("۱"), Category: ptr("burgers"), Description: ptr("گوشت با کاهو روی نان")}
	item := must(e.menu.Create(e.ctx, def.ID, in))
	if item.Layers == nil || len(item.Layers) != 0 {
		t.Fatalf("layers = %#v, want an empty list: the description must not choose them", item.Layers)
	}

	// The same picture may be used twice, and the order is the admin's.
	want := []models.ItemLayer{{Kind: "bunTop", Label: "نان"}, {Kind: "patty", Label: "گوشت"}, {Kind: "patty", Label: ""}, {Kind: "bunBottom", Label: ""}}
	sent := slices.Clone(want)
	sent[0].Label = "  نان "
	id := item.ID.Hex()
	if got := must(e.menu.Update(e.ctx, id, models.MenuItemInput{Layers: &sent})); !slices.Equal(got.Layers, want) {
		t.Fatalf("layers = %+v, want %+v", got.Layers, want)
	}
	if got := must(e.menu.Update(e.ctx, id, models.MenuItemInput{Price: ptr("۲")})); !slices.Equal(got.Layers, want) {
		t.Fatalf("another edit changed the layers: %+v", got.Layers)
	}
	if got := must(e.menu.PublicMenu(e.ctx, def.ID)); !slices.Equal(got[0].Items[0].Layers, want) {
		t.Fatalf("public layers = %+v", got[0].Items[0].Layers)
	}
	if got := must(e.menu.Update(e.ctx, id, models.MenuItemInput{Layers: &[]models.ItemLayer{}})); len(got.Layers) != 0 {
		t.Fatalf("layers were not removed: %+v", got.Layers)
	}

	for name, bad := range map[string][]models.ItemLayer{
		"path as kind": {{Kind: "../x"}},
		"no kind":      {{Label: "x"}},
		"long label":   {{Kind: "patty", Label: strings.Repeat("ب", 41)}},
		"too many":     make([]models.ItemLayer, 15),
	} {
		if _, err := e.menu.Update(e.ctx, id, models.MenuItemInput{Layers: &bad}); !isValidation(err) {
			t.Fatalf("%s: err = %v, want validation error", name, err)
		}
	}
}
