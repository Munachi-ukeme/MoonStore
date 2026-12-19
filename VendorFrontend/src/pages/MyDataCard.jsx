import { useState } from "react";
import { getMyData } from "../api/api";
import { downloadJson } from "../utils/downloadJson";
import styles from "./MyDataCard.module.css";

// lets a seller see and download everything MoonStore holds about them
const MyDataCard = () => {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const handleDownload = async () => {
        setLoading(true);
        setError("");

        const result = await getMyData();

        setLoading(false);

        if (result.error) {
            setError(result.error);
            return;
        }

        downloadJson(result, "my-moonstore-data.json");
    };

    return (
        <div className={styles.card}>
            <p className={styles.title}>Your data</p>
            <p className={styles.text}>
                Download a copy of what MoonStore holds about you and your store, and who receives it. We never store your NIN.
            </p>
            <button className={styles.btn} onClick={handleDownload} disabled={loading}>
                {loading ? "Preparing..." : "Download my data"}
            </button>
            {error ? <p className={styles.error}>{error}</p> : null}
        </div>
    );
};

export default MyDataCard;