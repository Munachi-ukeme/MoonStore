import { useState, useEffect } from "react";
import { createProduct, updateProduct, createCategory } from "../api/api";
import imageCompression from "browser-image-compression";
import styles from "./ProductForm.module.css";

const MAX_IMAGES = 5;
const SIZE_SUGGESTIONS = ["XS", "S", "M", "L", "XL", "XXL"];
const COLOR_SUGGESTIONS = ["Black", "White", "Red", "Blue", "Green", "Brown", "Pink", "Yellow"];
const NEW_CATEGORY = "__new__";

const ProductForm = ({ editingProduct, categories, onCategoryCreated, onSaved, onCancel }) => {
    const [name, setName] = useState("");
    const [price, setPrice] = useState("");
    const [description, setDescription] = useState("");
    const [categoryId, setCategoryId] = useState("");
    const [stockCount, setStockCount] = useState("");
    const [images, setImages] = useState([]);
    const [previews, setPreviews] = useState([]);
    const [colors, setColors] = useState([]);
    const [sizes, setSizes] = useState([]);
    const [colorInput, setColorInput] = useState("");
    const [sizeInput, setSizeInput] = useState("");
    const [newCategoryName, setNewCategoryName] = useState("");
    const [creatingCategory, setCreatingCategory] = useState(false);
    const [saving, setSaving] = useState(false);
    const [popup, setPopup] = useState(null);

    useEffect(() => {
        if (editingProduct) {
            setName(editingProduct.name || "");
            setPrice(editingProduct.price || "");
            setDescription(editingProduct.description || "");
            setCategoryId(editingProduct.categoryId?._id || editingProduct.categoryId || "");
            setColors(editingProduct.colors || []);
            setSizes(editingProduct.sizes || []);
            setStockCount(
                editingProduct.stockCount === undefined || editingProduct.stockCount === null
                    ? ""
                    : String(editingProduct.stockCount)
            );
        }
    }, [editingProduct]);

    // small previews of the chosen photos; the links are released when the photos change
    useEffect(() => {
        const urls = images.map((file) => URL.createObjectURL(file));
        setPreviews(urls);

        return () => {
            urls.forEach((url) => URL.revokeObjectURL(url));
        };
    }, [images]);

    // when editing, the photos already saved on the product
    const currentImages = editingProduct && Array.isArray(editingProduct.images) ? editingProduct.images : [];
    const showCurrent = currentImages.length > 0 && images.length === 0;
    const replacingCurrent = currentImages.length > 0 && images.length > 0;

    const toggleValue = (list, setList, value) => {
        setList(list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
    };

    const addTypedValue = (list, setList, input, setInput) => {
        const value = input.trim();
        if (!value || list.includes(value)) return;
        setList([...list, value]);
        setInput("");
    };

    const handleImageChange = (e) => {
        const selected = Array.from(e.target.files);
        e.target.value = null;

        if (images.length + selected.length > MAX_IMAGES) {
            setPopup({ title: "Too many photos", text: `You can add up to ${MAX_IMAGES} photos for one product.` });
            return;
        }

        setImages([...images, ...selected]);
    };

    const handleCategorySelect = (value) => {
        setCategoryId(value);
        setNewCategoryName("");
    };

    const handleCreateCategory = async () => {
        const categoryName = newCategoryName.trim();

        if (!categoryName) {
            setPopup({ title: "One more step", text: "Please type the new category name." });
            return;
        }

        setCreatingCategory(true);
        const data = await createCategory(categoryName);
        setCreatingCategory(false);

        if (data.error) {
            setPopup({ title: "Category not added", text: data.error });
            return;
        }

        onCategoryCreated(data);
        setCategoryId(data._id);
        setNewCategoryName("");
    };

    const handleSave = async () => {
        if (!editingProduct && images.length === 0) {
            setPopup({ title: "One more step", text: "Please add at least one photo of the product." });
            return;
        }

        if (!name.trim()) {
            setPopup({ title: "One more step", text: "Please enter the product name." });
            return;
        }

        if (!price || Number(price) <= 0) {
            setPopup({ title: "One more step", text: "Please enter the price. It must be more than 0." });
            return;
        }

        if (!categoryId || categoryId === NEW_CATEGORY) {
            setPopup({ title: "One more step", text: "Please choose a category, or add a new one." });
            return;
        }

        if (stockCount !== "" && (isNaN(stockCount) || Number(stockCount) < 0)) {
            setPopup({ title: "Check the stock", text: "Stock must be a number, 0 or more. Leave it empty if you do not want to track stock." });
            return;
        }

        setSaving(true);

        const formData = new FormData();
        formData.append("name", name.trim());
        formData.append("price", price);
        formData.append("description", description);
        formData.append("categoryId", categoryId);
        formData.append("colors", JSON.stringify(colors));
        formData.append("sizes", JSON.stringify(sizes));

    

        if (stockCount !== "") {
            formData.append("stockCount", stockCount);
        }

        try {
            for (const original of images) {
                if (original.size > 400 * 1024) {
                    const compressed = await imageCompression(original, {
                        maxSizeMB: 1,
                        maxWidthOrHeight: 1200,
                        useWebWorker: true,
                        initialQuality: 0.85,
                    });
                    formData.append("images", compressed, original.name);
                } else {
                    formData.append("images", original);
                }
            }
        } catch (err) {
            setSaving(false);
            setPopup({ title: "Photo problem", text: "We could not prepare your photos. Please try again." });
            return;
        }

        const data = editingProduct
            ? await updateProduct(editingProduct._id, formData)
            : await createProduct(formData);

        setSaving(false);

        if (data.error) {
            setPopup({ title: "Product not saved", text: data.error });
            return;
        }

        onSaved(data);
    };

    return (
        <div className={styles.form}>
            <div className={styles.header}>
                <h3 className={styles.title}>{editingProduct ? "Edit product" : "Add product"}</h3>
                <button className={styles.closeBtn} onClick={onCancel} aria-label="Close">
                    ✕
                </button>
            </div>

            <div className={styles.body}>
                <div className={styles.field}>
                    <label className={styles.label}>
                        Photos
                        <span className={styles.counter}>
                            {showCurrent ? `${currentImages.length} current` : `${images.length}/${MAX_IMAGES}`}
                        </span>
                    </label>

                    <div className={styles.photoGrid}>
                        {showCurrent
                            ? currentImages.map((url, index) => (
                                  <div key={url} className={styles.photo}>
                                      <img src={url} alt={`Current photo ${index + 1}`} className={styles.photoImg} />
                                      {index === 0 ? <span className={styles.cover}>Cover</span> : null}
                                  </div>
                              ))
                            : null}

                        {previews.map((url, index) => (
                            <div key={url} className={styles.photo}>
                                <img src={url} alt={`Photo ${index + 1}`} className={styles.photoImg} />
                                {index === 0 ? <span className={styles.cover}>Cover</span> : null}
                                <button
                                    type="button"
                                    className={styles.photoRemove}
                                    onClick={() => setImages(images.filter((_, i) => i !== index))}
                                    aria-label="Remove photo"
                                >
                                    ✕
                                </button>
                            </div>
                        ))}

                        {images.length < MAX_IMAGES ? (
                            <label className={styles.photoAdd}>
                                <input type="file" accept="image/*" multiple className={styles.fileInput} onChange={handleImageChange} />
                                {showCurrent ? "Replace" : "+ Add"}
                            </label>
                        ) : null}
                    </div>

                    {showCurrent ? (
                        <p className={styles.photoNote}>
                            These are your current photos. Tap Replace to choose new ones. The new photos will replace all of these.
                        </p>
                    ) : null}

                    {replacingCurrent ? (
                        <div className={styles.photoNoteRow}>
                            <p className={styles.photoNote}>These new photos will replace your current photos when you save.</p>
                            <button type="button" className={styles.linkBtn} onClick={() => setImages([])}>
                                Keep current photos
                            </button>
                        </div>
                    ) : null}
                </div>

                <div className={styles.field}>
                    <label className={styles.label}>Product name</label>
                    <input
                        type="text"
                        className={styles.input}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g Ankara gown"
                    />
                </div>

                <div className={styles.twoCols}>
                    <div className={styles.field}>
                        <label className={styles.label}>Price (₦)</label>
                        <input
                            type="number"
                            inputMode="numeric"
                            className={styles.input}
                            value={price}
                            onChange={(e) => setPrice(e.target.value)}
                            placeholder="e.g 15000"
                            min="0"
                        />
                    </div>

                    <div className={styles.field}>
                        <label className={styles.label}>Stock (optional)</label>
                        <input
                            type="number"
                            inputMode="numeric"
                            className={styles.input}
                            value={stockCount}
                            onChange={(e) => setStockCount(e.target.value)}
                            placeholder="e.g 20"
                            min="0"
                        />
                    </div>
                </div>
                <p className={styles.hint}>
                    Set the stock and buyers see how many are left, and you get an email when it is low. Leave it empty if you do not want to track stock.
                </p>

                <div className={styles.field}>
                    <label className={styles.label}>Category</label>
                    <select className={styles.input} value={categoryId} onChange={(e) => handleCategorySelect(e.target.value)}>
                        <option value="">Choose a category</option>
                        {categories.map((cat) => (
                            <option key={cat._id} value={cat._id}>
                                {cat.name}
                            </option>
                        ))}
                        <option value={NEW_CATEGORY}>+ New category</option>
                    </select>

                    {categoryId === NEW_CATEGORY ? (
                        <div className={styles.newCategory}>
                            <input
                                type="text"
                                className={styles.input}
                                value={newCategoryName}
                                onChange={(e) => setNewCategoryName(e.target.value)}
                                placeholder="e.g Dresses"
                                maxLength={40}
                            />
                            <button type="button" className={styles.smallBtn} onClick={handleCreateCategory} disabled={creatingCategory}>
                                {creatingCategory ? "Adding..." : "Add"}
                            </button>
                        </div>
                    ) : null}
                </div>

                <div className={styles.field}>
                    <label className={styles.label}>Description (optional)</label>
                    <textarea
                        className={styles.input}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Material, fit, care instructions..."
                        rows={4}
                    />
                </div>

                <div className={styles.field}>
                    <label className={styles.label}>Sizes (optional)</label>
                    <div className={styles.chips}>
                        {SIZE_SUGGESTIONS.map((size) => (
                            <button
                                key={size}
                                type="button"
                                className={sizes.includes(size) ? `${styles.chip} ${styles.chipOn}` : styles.chip}
                                onClick={() => toggleValue(sizes, setSizes, size)}
                            >
                                {size}
                            </button>
                        ))}
                        {sizes
                            .filter((size) => !SIZE_SUGGESTIONS.includes(size))
                            .map((size) => (
                                <button key={size} type="button" className={`${styles.chip} ${styles.chipOn}`} onClick={() => toggleValue(sizes, setSizes, size)}>
                                    {size} ✕
                                </button>
                            ))}
                    </div>
                    <div className={styles.addRow}>
                        <input
                            type="text"
                            className={styles.input}
                            value={sizeInput}
                            onChange={(e) => setSizeInput(e.target.value)}
                            placeholder="Other size, e.g 42"
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                    e.preventDefault();
                                    addTypedValue(sizes, setSizes, sizeInput, setSizeInput);
                                }
                            }}
                        />
                        <button type="button" className={styles.smallBtn} onClick={() => addTypedValue(sizes, setSizes, sizeInput, setSizeInput)}>
                            Add
                        </button>
                    </div>
                </div>

                <div className={styles.field}>
                    <label className={styles.label}>Colors (optional)</label>
                    <div className={styles.chips}>
                        {COLOR_SUGGESTIONS.map((color) => (
                            <button
                                key={color}
                                type="button"
                                className={colors.includes(color) ? `${styles.chip} ${styles.chipOn}` : styles.chip}
                                onClick={() => toggleValue(colors, setColors, color)}
                            >
                                {color}
                            </button>
                        ))}
                        {colors
                            .filter((color) => !COLOR_SUGGESTIONS.includes(color))
                            .map((color) => (
                                <button key={color} type="button" className={`${styles.chip} ${styles.chipOn}`} onClick={() => toggleValue(colors, setColors, color)}>
                                    {color} ✕
                                </button>
                            ))}
                    </div>
                    <div className={styles.addRow}>
                        <input
                            type="text"
                            className={styles.input}
                            value={colorInput}
                            onChange={(e) => setColorInput(e.target.value)}
                            placeholder="Other color, e.g Wine"
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                    e.preventDefault();
                                    addTypedValue(colors, setColors, colorInput, setColorInput);
                                }
                            }}
                        />
                        <button type="button" className={styles.smallBtn} onClick={() => addTypedValue(colors, setColors, colorInput, setColorInput)}>
                            Add
                        </button>
                    </div>
                </div>
            </div>

            <div className={styles.footer}>
                <button type="button" className={styles.cancelBtn} onClick={onCancel}>
                    Cancel
                </button>
                <button type="button" className={styles.saveBtn} onClick={handleSave} disabled={saving}>
                    {saving ? "Saving..." : editingProduct ? "Update product" : "Add product"}
                </button>
            </div>

            {popup ? (
                <div className={styles.popupOverlay}>
                    <div className={styles.popup}>
                        <h3 className={styles.popupTitle}>{popup.title}</h3>
                        <p className={styles.popupText}>{popup.text}</p>
                        <button className={styles.saveBtn} onClick={() => setPopup(null)}>
                            OK
                        </button>
                    </div>
                </div>
            ) : null}
        </div>
    );
};

export default ProductForm;