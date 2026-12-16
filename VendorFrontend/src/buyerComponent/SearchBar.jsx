import { IoSearchOutline, IoCloseCircle } from "react-icons/io5";
import styles from "./SearchBar.module.css";

const SearchBar = ({ value, onChange }) => {
    return (
        <div className={styles.wrapper}>
            <IoSearchOutline className={styles.icon} aria-hidden="true" />

            <input
                type="search"
                className={styles.input}
                placeholder="Search products"
                aria-label="Search products"
                value={value}
                onChange={(e) => onChange(e.target.value)}
            />

            {value ? (
                <button type="button" className={styles.clearBtn} onClick={() => onChange("")} aria-label="Clear search">
                    <IoCloseCircle />
                </button>
            ) : null}
        </div>
    );
};

export default SearchBar;