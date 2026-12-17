import { Link } from "react-router-dom";
import styles from "./PreviewBanner.module.css";

// shown only to the store owner while the store is not open to buyers yet
const PreviewBanner = () => (
    <div className={styles.banner}>
        <p className={styles.text}>Preview: buyers can't see your store yet.</p>
        <Link className={styles.link} to="/dashboard">
            Open my dashboard
        </Link>
    </div>
);

export default PreviewBanner;