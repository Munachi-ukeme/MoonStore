const Product = require("../models/Product")
const Category = require("../models/Category")
const { cloudinary } = require("../config/cloudinary")

const generateSlug = (name) => {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, "-")
}

const getProducts = async (req, res) => {
  try {
    const products = await Product.find({ sellerId: req.seller._id }).populate(
      "categoryId",
      "name"
    )
    res.json(products)
  } catch (error) {
    res.status(500).json({ message: error.message })
  }
}

const addProduct = async (req, res) => {
  try {
    const { name, price, description, categoryId, stockCount } = req.body

    const cleanName = typeof name === "string" ? name.trim() : ""
    if (cleanName.length < 1 || cleanName.length > 120) {
      return res.status(400).json({ message: "Product name must be 1 to 120 characters" })
    }

    const cleanPrice = Number(price)
    if (!Number.isFinite(cleanPrice) || cleanPrice <= 0 || cleanPrice > 100000000) {
      return res.status(400).json({ message: "Enter a valid price" })
    }

    const cleanDescription = typeof description === "string" ? description.trim().slice(0, 2000) : ""

    // the category must belong to THIS seller
    const category = await Category.findOne({ _id: categoryId, sellerId: req.seller._id })
    if (!category) {
      return res.status(404).json({ message: "Category not found" })
    }

    let slug = generateSlug(cleanName) || "item"

    const RESERVED_SLUGS = ["orders", "chat"]
    if (RESERVED_SLUGS.includes(slug)) {
      slug = `${slug}-item`
    }

    const existingSlug = await Product.findOne({ sellerId: req.seller._id, slug })
    if (existingSlug) {
      slug = `${slug}-${Date.now()}`
    }

    let images = []
    if (req.files && req.files.length > 0) {
      images = req.files.map((file) => file.path)
    }

    // colors and sizes arrive as JSON text; a bad value must not crash the request
    const readList = (raw) => {
      if (!raw) return []
      let list = raw
      if (typeof raw === "string") {
        try {
          list = JSON.parse(raw)
        } catch (err) {
          return null
        }
      }
      if (!Array.isArray(list)) return null
      return list
        .filter((item) => typeof item === "string" && item.trim() !== "")
        .map((item) => item.trim().slice(0, 30))
        .slice(0, 20)
    }

    const colors = readList(req.body.colors)
    const sizes = readList(req.body.sizes)
    if (colors === null || sizes === null) {
      return res.status(400).json({ message: "Invalid colors or sizes" })
    }

    const productData = {
      sellerId: req.seller._id,
      categoryId,
      name: cleanName,
      price: cleanPrice,
      description: cleanDescription,
      images,
      slug,
      colors,
      sizes,
    }

    if (stockCount !== undefined && stockCount !== "") {
      const stock = Number(stockCount)
      if (!Number.isInteger(stock) || stock < 0 || stock > 100000) {
        return res.status(400).json({ message: "Stock must be a whole number" })
      }
      productData.stockCount = stock
      productData.inStock = stock > 0
    }

    const product = await Product.create(productData)

    res.status(201).json(product)
  } catch (error) {
    console.error("addProduct error:", error.message)
    res.status(500).json({ message: "Something went wrong. Please try again." })
  }
}

// turns the colors / sizes sent by the form into a short, clean list of words
const cleanList = (value) => {
  const list = typeof value === "string" ? JSON.parse(value) : value
  if (!Array.isArray(list)) return null

  return list
    .filter((item) => typeof item === "string")
    .map((item) => item.trim().slice(0, 30))
    .filter(Boolean)
    .slice(0, 20)
}

const editProduct = async (req, res) => {
  try {
    const { name, price, description, categoryId, inStock, stockCount } = req.body

    const product = await Product.findById(req.params.id)
    if (!product) {
      return res.status(404).json({ message: "Product not found" })
    }

    if (product.sellerId.toString() !== req.seller._id.toString()) {
      return res.status(403).json({ message: "Access denied" })
    }

    if (price !== undefined && (!Number.isFinite(Number(price)) || Number(price) <= 0)) {
      return res.status(400).json({ message: "Price must be more than 0" })
    }

    if (stockCount !== undefined && stockCount !== "") {
      const checkStock = Number(stockCount)
      if (!Number.isInteger(checkStock) || checkStock < 0) {
        return res.status(400).json({ message: "Stock must be a whole number, 0 or more" })
      }
    }

    // the product link (slug) is not changed when the name changes,
    // so links the seller already shared on Instagram and WhatsApp keep working
    product.name = name ? String(name).trim() : product.name
    product.price = price !== undefined ? Number(price) : product.price
    product.description = description !== undefined ? description : product.description
    product.categoryId = categoryId || product.categoryId

    if (stockCount !== undefined && stockCount !== "") {
      const newStock = Number(stockCount)
      product.stockCount = newStock
      product.inStock = newStock > 0

      // seller restocked above the low threshold — reset the notify flag
      // so a future dip to low stock sends a fresh email
      if (newStock > 5) {
        product.lowStockNotified = false
      }
    } else if (inStock !== undefined) {
      product.inStock = inStock
    }

    if (req.body.colors) {
      const colors = cleanList(req.body.colors)
      if (colors) product.colors = colors
    }

    if (req.body.sizes) {
      const sizes = cleanList(req.body.sizes)
      if (sizes) product.sizes = sizes
    }

    // new photos replace the old ones. the old ones are removed from Cloudinary
    // only AFTER the product is saved, so a failed save never loses the old photos
    let oldImages = []
    if (req.files && req.files.length > 0) {
      oldImages = product.images
      product.images = req.files.map((file) => file.path)
    }

    const updatedProduct = await product.save()

    for (const imageUrl of oldImages) {
      const publicId = imageUrl.split("/").pop().split(".")[0]
      await cloudinary.uploader.destroy(`moonstore/${publicId}`).catch((err) => {
        console.error("Cloudinary deletion error:", err.message)
      })
    }

    res.json(updatedProduct)
  } catch (error) {
    console.error("editProduct error:", error.message)
    res.status(500).json({ message: "Could not update the product" })
  }
}

const deleteProduct = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id)
    if (!product) {
      return res.status(404).json({ message: "Product not found" })
    }

    if (product.sellerId.toString() !== req.seller._id.toString()) {
      return res.status(403).json({ message: "Access denied" })
    }

    for (const imageUrl of product.images) {
      const publicId = imageUrl.split("/").pop().split(".")[0]
      await cloudinary.uploader.destroy(`moonstore/${publicId}`).catch((err) => {
        console.error("Cloudinary deletion error:", err.message)
      })
    }

    await product.deleteOne()

    res.json({ message: "Product deleted successfully" })
  } catch (error) {
    res.status(500).json({ message: error.message })
  }
}

module.exports = { getProducts, addProduct, editProduct, deleteProduct }