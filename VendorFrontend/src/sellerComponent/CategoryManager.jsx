import { useState } from "react";
import { createCategory, updateCategory, deleteCategory } from "../api/api";
import styles from "./CategoryManager.module.css";

// the parent page owns the list, so the filter chips and the product form always match
const CategoryManager = ({ categories, counts, onChange }) => {
    const [input, setInput] = useState("");
    const [editingCategory, setEditingCategory] = useState(null);
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [toDelete, setToDelete] = useState(null);
    const [message, setMessage] = useState(null);

    const showMessage = (text, isError) => {
        setMessage({ text, isError });
        if (!isError) {
            setTimeout(() => setMessage(null), 1800);
        }
    };

    const handleEditClick = (category) => {
        setEditingCategory(category);
        setInput(category.name);
        setMessage(null);
    };

    const handleCancelEdit = () => {
        setEditingCategory(null);
        setInput("");
        setMessage(null);
    };

    const handleSave = async () => {
        const name = input.trim();

        if (!name) {
            showMessage("Please type a category name.", true);
            return;
        }

        setSaving(true);

        if (editingCategory) {
            const data = await updateCategory(editingCategory._id, name);
            setSaving(false);

            if (data.error) {
                showMessage(data.error, true);
                return;
            }

            onChange(categories.map((cat) => (cat._id === editingCategory._id ? data : cat)));
            setEditingCategory(null);
            setInput("");
            showMessage("Category updated.", false);
            return;
        }

        const data = await createCategory(name);
        setSaving(false);

        if (data.error) {
            showMessage(data.error, true);
            return;
        }

        onChange([data, ...categories]);
        setInput("");
        showMessage("Category added.", false);
    };

    const handleConfirmDelete = async () => {
        setDeleting(true);
        const data = await deleteCategory(toDelete._id);
        setDeleting(false);

        if (data.error) {
            setToDelete(null);
            showMessage(data.error, true);
            return;
        }

        onChange(categories.filter((cat) => cat._id !== toDelete._id));
        setToDelete(null);
        showMessage("Category deleted.", false);
    };

    return (
        <div className={styles.container}>
            <div className={styles.inputRow}>
                <input
                    type="text"
                    className={styles.input}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="e.g Dresses"
                    maxLength={40}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") handleSave();
                    }}
                />
                <button className={styles.saveBtn} onClick={handleSave} disabled={saving}>
                    {saving ? "Saving..." : editingCategory ? "Update" : "Add"}
                </button>
                {editingCategory ? (
                    <button className={styles.ghostBtn} onClick={handleCancelEdit}>
                        Cancel
                    </button>
                ) : null}
            </div>

            {message ? (
                <p className={message.isError ? styles.error : styles.success}>{message.text}</p>
            ) : null}

            {categories.length === 0 ? (
                <p className={styles.empty}>You have no categories yet. Add your first one above, for example "Dresses" or "Shoes".</p>
            ) : (
                <div className={styles.list}>
                    {categories.map((cat) => (
                        <div key={cat._id} className={styles.row}>
                            <div className={styles.rowInfo}>
                                <p className={styles.name}>{cat.name}</p>
                                <p className={styles.count}>
                                    {counts[cat._id] || 0} {(counts[cat._id] || 0) === 1 ? "product" : "products"}
                                </p>
                            </div>
                            <button className={styles.editBtn} onClick={() => handleEditClick(cat)}>
                                Edit
                            </button>
                            <button className={styles.deleteBtn} onClick={() => setToDelete(cat)}>
                                Delete
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {toDelete ? (
                <div className={styles.confirmOverlay}>
                    <div className={styles.confirm}>
                        <h3 className={styles.confirmTitle}>Delete "{toDelete.name}"?</h3>
                        <p className={styles.confirmText}>
                            {(counts[toDelete._id] || 0) > 0
                                ? `${counts[toDelete._id]} of your products are in this category. This cannot be undone.`
                                : "This cannot be undone."}
                        </p>
                        <div className={styles.confirmBtns}>
                            <button className={styles.ghostBtn} onClick={() => setToDelete(null)}>
                                Keep it
                            </button>
                            <button className={styles.dangerBtn} onClick={handleConfirmDelete} disabled={deleting}>
                                {deleting ? "Deleting..." : "Yes, delete"}
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}
        </div>
    );
};

export default CategoryManager;