import { IoSearchOutline, IoCloseCircle } from "react-icons/io5";
import styles from "./SearchBar.module.css";

// onSubmit is optional: pages that search on Enter (not while typing) pass it in
const SearchBar = ({ value, onChange, onSubmit, autoFocus = false }) => {
    const handleSubmit = (e) => {
        e.preventDefault();
        if (onSubmit) onSubmit();
    };

    return (
        <form className={styles.wrapper} onSubmit={handleSubmit} role="search">
            <IoSearchOutline className={styles.icon} aria-hidden="true" />

            <input
                type="search"
                enterKeyHint="search"
                className={styles.input}
                placeholder="Search products"
                aria-label="Search products"
                maxLength={100}
                autoFocus={autoFocus}
                value={value}
                onChange={(e) => onChange(e.target.value)}
            />

            {value ? (
                <button type="button" className={styles.clearBtn} onClick={() => onChange("")} aria-label="Clear search">
                    <IoCloseCircle />
                </button>
            ) : null}
        </form>
    );
};

export default SearchBar;