# SEO Manager Integration Test Guide

## 🧪 How to Test SEO Manager

### Test 1: Products Listing Page

**Steps:**
1. **Admin Panel:**
   - Go to SEO Manager
   - Select "Products Listing"
   - Set Title: "Buy Premium Art Frames - Shilpani"
   - Set Description: "Shop our complete collection..."
   - Save

2. **User Frontend:**
   - Visit `/products`
   - **Check browser tab** → Should show "Buy Premium Art Frames - Shilpani"
   - **Check page source** → Meta description should match
   - **Verify products** → Product list should be unchanged ✅

**Expected Result:**
- ✅ Browser tab title changed
- ✅ Meta description changed
- ✅ Product list: **UNCHANGED** (same products, same layout)

---

### Test 2: Product Detail Page

**Steps:**
1. **Admin Panel:**
   - Go to SEO Manager
   - Select "Product Detail"
   - Set Title: "{{Product Name}} - Premium Art Frame"
   - Save

2. **User Frontend:**
   - Visit `/products/[any-product-id]`
   - **Check browser tab** → Should show product name + template
   - **Verify product** → Product details unchanged ✅

**Expected Result:**
- ✅ Title includes product name
- ✅ Product content: **UNCHANGED**

---

### Test 3: Verify Product List Unchanged

**Before SEO:**
- Visit `/products`
- Note: Products shown, layout, filters

**After Setting SEO:**
- Admin sets SEO for "Products Listing"
- Visit `/products` again
- **Compare:**
  - ✅ Same products shown
  - ✅ Same layout
  - ✅ Same filters
  - ✅ Same pagination
  - ✅ Only browser tab title changed

---

## ✅ Confirmation

**SEO Manager:**
- ✅ Only affects meta tags
- ✅ Does NOT change product listings
- ✅ Does NOT change page content
- ✅ Works with existing pages seamlessly

**Product List:**
- ✅ Always shows products from database
- ✅ SEO settings don't affect which products are shown
- ✅ SEO settings don't affect how products are displayed

