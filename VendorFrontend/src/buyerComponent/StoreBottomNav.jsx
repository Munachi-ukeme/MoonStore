// Sits fixed at the bottom of every store page.
// It reads the saved email to decide where the buyer goes:
// this store's orders, all their orders, or the email popup first.

import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { IoChatbubbleEllipsesOutline, IoGridOutline } from "react-icons/io5";
import { getSavedEmail } from "../utils/session";
import EmailCapturePopup from "../buyerComponent/EmailCapturePopup";
import styles from "./StoreBottomNav.module.css";

const StoreBottomNav = ({ sellerId, slug }) => {
    const navigate = useNavigate();
    const [savedEmail, setSavedEmail] = useState(null);
    const [showPopup, setShowPopup] = useState(false);

    useEffect(() => {
        setSavedEmail(getSavedEmail());
    }, []);

    // goes to this seller's conversation list
    const handleMyOrdersClick = () => {
        navigate(`/${slug}/orders`);
    };

    const handleDashboardClick = () => {
        if (savedEmail) {
            navigate("/my-orders");
            return;
        }
        setShowPopup(true);
    };

    const handlePopupClose = () => {
        setShowPopup(false);
        // check again in case they just saved their email
        setSavedEmail(getSavedEmail());
    };

    return (
        <>
            <nav className={styles.nav} aria-label="Store navigation">
                <button className={styles.navBtn} onClick={handleMyOrdersClick}>
                    <IoChatbubbleEllipsesOutline className={styles.navIcon} aria-hidden="true" />
                    <span className={styles.navLabel}>My Orders</span>
                </button>

                <button className={styles.navBtn} onClick={handleDashboardClick}>
                    <IoGridOutline className={styles.navIcon} aria-hidden="true" />
                    <span className={styles.navLabel}>All Orders</span>
                </button>
            </nav>

            <EmailCapturePopup show={showPopup} onClose={handlePopupClose} sellerId={sellerId} />
        </>
    );
};

export default StoreBottomNav;