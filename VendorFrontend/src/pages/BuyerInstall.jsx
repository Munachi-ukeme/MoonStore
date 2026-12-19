import { useState, useEffect } from "react";
import { getInstallState, runInstall } from "../utils/installApp";
import styles from "./BuyerInstall.module.css";

// asks a buyer to put the MoonStore Orders app on their home screen. Nothing shows once it is installed
const BuyerInstall = () => {
    const [state, setState] = useState(getInstallState());

    useEffect(() => {
        // App.jsx saves the browser's install offer; this runs right after it
        const refresh = () => setTimeout(() => setState(getInstallState()), 0);

        window.addEventListener("beforeinstallprompt", refresh);
        window.addEventListener("appinstalled", refresh);

        return () => {
            window.removeEventListener("beforeinstallprompt", refresh);
            window.removeEventListener("appinstalled", refresh);
        };
    }, []);

    const handleInstall = async () => {
        await runInstall();
        setState(getInstallState());
    };

    if (state === "prompt") {
        return (
            <div className={styles.card}>
                <p className={styles.title}>Get the MoonStore Orders app</p>
                <p className={styles.text}>Open your orders in one tap and get shipping updates on your phone.</p>
                <button className={styles.btn} onClick={handleInstall}>
                    Install app
                </button>
            </div>
        );
    }

    if (state === "iphone") {
        return (
            <div className={styles.card}>
                <p className={styles.title}>Get the MoonStore Orders app</p>
                <p className={styles.text}>
                    Tap the Share button in Safari, choose Add to Home Screen, then open MoonStore from your Home Screen.
                    You will need it there to get notifications on iPhone.
                </p>
            </div>
        );
    }

    return null;
};

export default BuyerInstall;