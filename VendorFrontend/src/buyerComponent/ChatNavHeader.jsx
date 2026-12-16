// Sits at the top of every buyer chat: back to all orders, or on to the store.

import { useNavigate } from "react-router-dom";
import styles from "./ChatNavHeader.module.css";

const ChatNavHeader = ({ storeSlug }) => {
    const navigate = useNavigate();

    return (
        <div className={styles.header}>
            <button className={styles.link} onClick={() => navigate("/my-orders")}>
                ← All Orders
            </button>
            <button className={styles.link} onClick={() => navigate(`/${storeSlug}`)}>
                Visit Store →
            </button>
        </div>
    );
};

export default ChatNavHeader;