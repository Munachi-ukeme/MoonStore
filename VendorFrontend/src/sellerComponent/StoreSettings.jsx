import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";
import {
    IoStorefrontOutline,
    IoBicycleOutline,
    IoLockClosedOutline,
    IoPhonePortraitOutline,
    IoMegaphoneOutline,
    IoChatbubbleEllipsesOutline,
    IoTrashOutline,
    IoCardOutline,
    IoChevronForward,
    IoChevronBack,
} from "react-icons/io5";
import {
    updateStoreSettings,
    deleteSellerAccount,
    updateDeliveryOptions,
    getBanks,
    verifyAccount,
    changeBankAccount,
} from "../api/api";
import ChangePassword from "../sellerComponent/ChangePassword";
import InstallAppButton from "../sellerComponent/InstallAppButton";
import styles from "./StoreSettings.module.css";

const SECTION_TITLES = {
    store: "Store settings",
    delivery: "Delivery options",
    bank: "Bank account",
    password: "Change password",
    installApp: "Install app",
    delete: "Delete account",
};

const MenuRow = ({ Icon, title, sub, onClick, active, danger, disabled }) => (
    <button
        className={active ? `${styles.menuRow} ${styles.menuRowActive}` : styles.menuRow}
        onClick={onClick}
        disabled={disabled}
    >
        <span className={danger ? `${styles.menuIcon} ${styles.menuIconDanger}` : styles.menuIcon}>
            <Icon />
        </span>
        <span className={styles.menuText}>
            <span className={danger ? `${styles.menuTitle} ${styles.dangerText}` : styles.menuTitle}>{title}</span>
            <span className={styles.menuSub}>{sub}</span>
        </span>
        <IoChevronForward className={styles.chevron} />
    </button>
);

// shows the photo the store has now, or the new one the seller just picked
const ImagePicker = ({ label, current, file, onPick, wide }) => {
    const [preview, setPreview] = useState("");

    useEffect(() => {
        if (!file) {
            setPreview("");
            return;
        }

        const url = URL.createObjectURL(file);
        setPreview(url);

        return () => URL.revokeObjectURL(url);
    }, [file]);

    const shown = preview || current || "";

    return (
        <div className={styles.field}>
            <p className={styles.label}>{label}</p>
            <div className={wide ? `${styles.picker} ${styles.pickerWide}` : styles.picker}>
                {shown ? (
                    <img src={shown} alt={label} className={wide ? `${styles.pickImg} ${styles.pickImgWide}` : styles.pickImg} />
                ) : (
                    <span className={wide ? `${styles.pickImg} ${styles.pickImgWide} ${styles.pickEmpty}` : `${styles.pickImg} ${styles.pickEmpty}`}>
                        No image
                    </span>
                )}
                <label className={styles.pickBtn}>
                    <input
                        type="file"
                        accept="image/*"
                        className={styles.fileInput}
                        onChange={(e) => onPick(e.target.files[0] || null)}
                    />
                    {shown ? "Change" : "Choose a photo"}
                </label>
            </div>
        </div>
    );
};

const StoreSettings = () => {
    const { seller, logout, updateSeller } = useAuth();
    const navigate = useNavigate();

    // null means no section is open: the menu shows on phones, and Store settings shows on desktop
    const [activeSection, setActiveSection] = useState(null);

    // one popup for every message. "after" says what happens when the seller taps OK
    const [popup, setPopup] = useState(null);

    // store settings
    const [businessName, setBusinessName] = useState("");
    const [tagline, setTagline] = useState("");
    const [whatsappNumber, setWhatsappNumber] = useState("");
    const [address, setAddress] = useState("");
    const [phoneNumber, setPhoneNumber] = useState("");
    const [logo, setLogo] = useState(null);
    const [banner, setBanner] = useState(null);
    const [loading, setLoading] = useState(false);

    // bank account (verified sellers only)
    const [banks, setBanks] = useState([]);
    const [bankLoading, setBankLoading] = useState(false);
    const [bankCode, setBankCode] = useState("");
    const [bankName, setBankName] = useState("");
    const [accountNumber, setAccountNumber] = useState("");
    const [bankPassword, setBankPassword] = useState("");
    const [resolvedName, setResolvedName] = useState("");
    const [accountError, setAccountError] = useState("");
    const [resolving, setResolving] = useState(false);
    const [bankSaving, setBankSaving] = useState(false);

    // delivery
    const [deliveryZones, setDeliveryZones] = useState([]);
    const [deliveryLoading, setDeliveryLoading] = useState(false);

    // delete account
    const [showDeleteWarning, setShowDeleteWarning] = useState(false);
    const [deleteLoading, setDeleteLoading] = useState(false);
    const [reason, setReason] = useState("");
    const [reasonError, setReasonError] = useState("");
    const [deletePassword, setDeletePassword] = useState("");
    const [exitReason, setExitReason] = useState("");

    const current = activeSection || "store";

    useEffect(() => {
        if (!seller) return;
        setBusinessName(seller.businessName || "");
        setTagline(seller.tagline || "");
        setWhatsappNumber(seller.whatsappNumber || "");
        setAddress(seller.address || "");
        setPhoneNumber(seller.phoneNumber || "");
        setDeliveryZones(
            (seller.deliveryOptions || []).map((zone) => ({
                label: zone.label,
                price: String(zone.price),
                estimatedDays: String(zone.estimatedDays),
            }))
        );
    }, [seller]);

    // the bank list loads only when the bank section opens
    useEffect(() => {
        if (current !== "bank" || banks.length > 0) return;

        const loadBanks = async () => {
            setBankLoading(true);
            const result = await getBanks();
            if (!result.error && result.banks) {
                setBanks(
                    result.banks.filter((bank, index, self) => self.findIndex((b) => b.code === bank.code) === index)
                );
            }
            setBankLoading(false);
        };

        loadBanks();
    }, [current, banks.length]);

    // look up the account name once the number and bank are both filled in
    useEffect(() => {
        if (accountNumber.length !== 10 || !bankCode) {
            setResolvedName("");
            setAccountError("");
            return;
        }

        let cancelled = false;

        const resolve = async () => {
            setResolving(true);
            setResolvedName("");
            setAccountError("");
            const result = await verifyAccount(accountNumber, bankCode);

            if (cancelled) return;

            if (result.error) {
                setAccountError("Account not found. Check the number and the bank.");
            } else {
                setResolvedName(result.accountName);
            }
            setResolving(false);
        };

        resolve();

        return () => {
            cancelled = true;
        };
    }, [accountNumber, bankCode]);

    const showPopup = (title, text, after) => {
        setPopup({ title, text, after: after || "" });
    };

    const goBack = () => {
        setActiveSection(null);
    };

    const closePopup = () => {
        const after = popup ? popup.after : "";
        setPopup(null);

        if (after === "back") goBack();
    };

    const handleSave = async () => {
        if (!businessName.trim()) {
            showPopup("One more step", "Please enter your business name.");
            return;
        }

        setLoading(true);

        const formData = new FormData();
        formData.append("businessName", businessName);
        formData.append("tagline", tagline);
        formData.append("whatsappNumber", whatsappNumber);
        formData.append("address", address);
        formData.append("phoneNumber", phoneNumber);

        if (logo) formData.append("logo", logo);
        if (banner) formData.append("bannerImage", banner);

        const data = await updateStoreSettings(formData);
        setLoading(false);

        if (data?.error) {
            showPopup("Settings not saved", data.error);
            return;
        }

        updateSeller(data.seller);
        setLogo(null);
        setBanner(null);
        showPopup("Saved", "Your store settings are updated.", "back");
    };

    const handleZoneChange = (index, field, value) => {
        setDeliveryZones((prev) => prev.map((zone, i) => (i === index ? { ...zone, [field]: value } : zone)));
    };

    const handleAddZone = () => {
        if (deliveryZones.length >= 10) {
            showPopup("That is the limit", "You can add up to 10 delivery options.");
            return;
        }
        setDeliveryZones((prev) => [...prev, { label: "", price: "", estimatedDays: "" }]);
    };

    const handleRemoveZone = (index) => {
        setDeliveryZones((prev) => prev.filter((_, i) => i !== index));
    };

    const handleSaveDelivery = async () => {
        if (deliveryZones.length === 0) {
            showPopup("One more step", "Add at least one delivery option before saving.");
            return;
        }

        const hasBlank = deliveryZones.some(
            (zone) => !zone.label.trim() || zone.price === "" || zone.estimatedDays === ""
        );

        if (hasBlank) {
            showPopup("One more step", "Fill in every field, or remove the empty delivery option.");
            return;
        }

        setDeliveryLoading(true);
        const data = await updateDeliveryOptions(
            deliveryZones.map((zone) => ({
                label: zone.label.trim(),
                price: Number(zone.price),
                estimatedDays: Number(zone.estimatedDays),
            }))
        );
        setDeliveryLoading(false);

        if (data?.error) {
            showPopup("Delivery options not saved", data.error);
            return;
        }

        updateSeller(data.seller);
        showPopup("Saved", "Your delivery options are updated.", "back");
    };

    const handleBankSelect = (e) => {
        const selected = banks.find((b) => b.code === e.target.value);
        setBankCode(selected ? selected.code : "");
        setBankName(selected ? selected.name : "");
    };

    const handleSaveBank = async () => {
        if (!bankCode) {
            showPopup("One more step", "Please select your bank.");
            return;
        }

        if (accountNumber.length !== 10) {
            showPopup("One more step", "Enter a valid 10-digit account number.");
            return;
        }

        if (!resolvedName) {
            showPopup("Account not checked", "We could not get the account name. Check the number and the bank.");
            return;
        }

        if (!bankPassword) {
            showPopup("One more step", "Enter your password to confirm the change.");
            return;
        }

        setBankSaving(true);
        const data = await changeBankAccount(bankPassword, accountNumber, bankCode, bankName);
        setBankSaving(false);

        if (data?.error) {
            showPopup("Bank account not changed", data.error);
            return;
        }

        setBankPassword("");
        setAccountNumber("");
        setBankCode("");
        setBankName("");
        showPopup("Check your email", data.message, "back");
    };

    const closeDeletePopup = () => {
        setShowDeleteWarning(false);
        setDeletePassword("");
        setExitReason("");
        setReasonError("");
    };

    const handleDeleteAccount = async () => {
        if (!exitReason) {
            setReasonError("Please choose a reason for leaving.");
            return;
        }

        if (exitReason === "other" && reason.trim().length < 10) {
            setReasonError("Please tell us a little more (at least 10 characters).");
            return;
        }

        if (!deletePassword) {
            setReasonError("Please enter your password to confirm.");
            return;
        }

        setReasonError("");
        setDeleteLoading(true);
        const data = await deleteSellerAccount(exitReason, reason.trim(), deletePassword);
        setDeleteLoading(false);

        if (data?.error) {
            setReasonError(data.error);
            return;
        }

        logout();
        navigate("/login");
    };

    const handleHelpButton = () => {
        const message = `Hi, I need help with my MoonStore store. Business: ${seller?.businessName}`;
        window.open(`https://wa.me/2349126664419?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
    };

    const handleWhatsappChannelButton = () => {
        window.open("https://whatsapp.com/channel/0029Vb9UqZxIHphB9e1PQa0g", "_blank", "noopener,noreferrer");
    };

    // ── the section shown on the right (or full screen on phones) ──
    const renderStore = () => (
        <div className={styles.form}>
            <ImagePicker label="Logo" current={seller?.logo} file={logo} onPick={setLogo} />
            <ImagePicker label="Banner image" current={seller?.bannerImage} file={banner} onPick={setBanner} wide />

            <div className={styles.field}>
                <label className={styles.label}>Business name</label>
                <input className={styles.input} type="text" value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="Enter your business name" />
            </div>

            <div className={styles.field}>
                <label className={styles.label}>Tagline</label>
                <input className={styles.input} type="text" value={tagline} onChange={(e) => setTagline(e.target.value)} placeholder="e.g Your best fashion store" />
            </div>

            <div className={styles.twoCols}>
                <div className={styles.field}>
                    <label className={styles.label}>WhatsApp number</label>
                    <input className={styles.input} type="tel" value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)} placeholder="e.g 2348054867583" />
                </div>

                <div className={styles.field}>
                    <label className={styles.label}>Phone number</label>
                    <input className={styles.input} type="tel" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} placeholder="e.g +2349034596843" />
                </div>
            </div>

            <div className={styles.field}>
                <label className={styles.label}>Physical address</label>
                <input className={styles.input} type="text" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="e.g 12 Broad Street, Ikeja Lagos" />
            </div>

            <button className={styles.saveBtn} onClick={handleSave} disabled={loading}>
                {loading ? "Saving..." : "Save settings"}
            </button>
        </div>
    );

    const renderDelivery = () => (
        <div className={styles.form}>
            <p className={styles.hint}>
                Add the places you deliver to, like "Within Lagos" or "Outside Lagos". Buyers pick one on your product page and pay that delivery fee once per order. Set a price that covers your real courier cost, because it cannot be changed after the buyer has paid.
            </p>

            {deliveryZones.map((zone, index) => (
                <div key={index} className={styles.zoneCard}>
                    <div className={styles.field}>
                        <label className={styles.label}>Place</label>
                        <input
                            className={styles.input}
                            type="text"
                            value={zone.label}
                            onChange={(e) => handleZoneChange(index, "label", e.target.value)}
                            placeholder="e.g Within Lagos"
                            maxLength={40}
                        />
                    </div>

                    <div className={styles.twoCols}>
                        <div className={styles.field}>
                            <label className={styles.label}>Price (₦)</label>
                            <input
                                className={styles.input}
                                type="number"
                                inputMode="numeric"
                                min="0"
                                value={zone.price}
                                onChange={(e) => handleZoneChange(index, "price", e.target.value)}
                                placeholder="e.g 2000"
                            />
                        </div>

                        <div className={styles.field}>
                            <label className={styles.label}>Days</label>
                            <input
                                className={styles.input}
                                type="number"
                                inputMode="numeric"
                                min="1"
                                max="60"
                                value={zone.estimatedDays}
                                onChange={(e) => handleZoneChange(index, "estimatedDays", e.target.value)}
                                placeholder="e.g 2"
                            />
                        </div>
                    </div>

                    <button className={styles.removeZoneBtn} onClick={() => handleRemoveZone(index)}>
                        Remove
                    </button>
                </div>
            ))}

            <button className={styles.addZoneBtn} onClick={handleAddZone}>
                + Add delivery option
            </button>

            <button className={styles.saveBtn} onClick={handleSaveDelivery} disabled={deliveryLoading}>
                {deliveryLoading ? "Saving..." : "Save delivery options"}
            </button>
        </div>
    );

    const renderBank = () => (
        <div className={styles.form}>
            {seller?.bankDetails?.accountNumberLast4 ? (
                <p className={styles.hint}>
                    Current account: {seller.bankDetails.bankName || "Bank"} ending in {seller.bankDetails.accountNumberLast4}
                    {seller.bankDetails.accountName ? ` (${seller.bankDetails.accountName})` : ""}
                </p>
            ) : null}

            <p className={styles.hint}>
                For your safety, we only keep the last 4 digits of your account number. Your full number is sent to EscrowPay to pay you, and we cannot see it again.
            </p>

            <p className={styles.hint}>
                Double-check the new account. Your sales money will be sent there, and MoonStore cannot recover money sent to the wrong account. Use an account in your own name, exactly as it appears on your NIN.
            </p>
            <p className={styles.hint}>
                You can change it once a day, and only when you have no paid orders waiting to be settled.
            </p>

            <div className={styles.field}>
                <label className={styles.label}>New bank</label>
                {bankLoading ? (
                    <p className={styles.hint}>Loading banks...</p>
                ) : (
                    <select className={styles.input} value={bankCode} onChange={handleBankSelect}>
                        <option value="">Select your bank</option>
                        {banks.map((bank) => (
                            <option key={bank.code} value={bank.code}>
                                {bank.name}
                            </option>
                        ))}
                    </select>
                )}
            </div>

            <div className={styles.field}>
                <label className={styles.label}>New account number</label>
                <input
                    className={styles.input}
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    autoComplete="off"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ""))}
                    placeholder="10-digit account number"
                />
                {resolving ? <p className={styles.hint}>Checking the account...</p> : null}
                {resolvedName && !resolving ? <p className={styles.fieldOk}>✓ {resolvedName}</p> : null}
                {accountError ? <p className={styles.fieldBad}>{accountError}</p> : null}
            </div>

            <div className={styles.field}>
                <label className={styles.label}>Your password</label>
                <input
                    className={styles.input}
                    type="password"
                    autoComplete="current-password"
                    value={bankPassword}
                    onChange={(e) => setBankPassword(e.target.value)}
                    placeholder="Enter your password to confirm"
                />
            </div>

            <button className={styles.saveBtn} onClick={handleSaveBank} disabled={bankSaving}>
                {bankSaving ? "Saving..." : "Change bank account"}
            </button>
        </div>
    );

    const renderInstall = () => (
        <div className={styles.form}>
            <p className={styles.hint}>
                Install MoonStore on your phone for quick access to your dashboard, products and orders, just like a regular app.
            </p>
            <InstallAppButton />
        </div>
    );

    const renderDelete = () => (
        <div className={styles.form}>
            <div className={styles.warningBox}>
                <p className={styles.warningText}>
                    Deleting your account will permanently remove your store, all products, and all categories. This cannot be undone.
                </p>
            </div>

            <button className={styles.deleteBtn} onClick={() => setShowDeleteWarning(true)}>
                Delete my account
            </button>
        </div>
    );

    const renderSection = () => {
        if (current === "store") return renderStore();
        if (current === "delivery") return renderDelivery();
        if (current === "bank") return renderBank();
        if (current === "password") return <ChangePassword />;
        if (current === "installApp") return renderInstall();
        if (current === "delete") return renderDelete();
        return null;
    };

    const groups = [
        {
            label: "Your store",
            show: true,
            rows: [
                { key: "store", Icon: IoStorefrontOutline, title: "Store settings", sub: "Name, logo, banner, address", section: "store" },
                { key: "delivery", Icon: IoBicycleOutline, title: "Delivery options", sub: "Where you deliver, prices and days", section: "delivery" },
            ],
        },
        {
            label: "Payouts",
            show: !!seller?.subaccountVerified,
            rows: [
                { key: "bank", Icon: IoCardOutline, title: "Bank account", sub: "Change where your sales money goes", section: "bank" },
            ],
        },
        {
            label: "Account",
            show: true,
            rows: [
                { key: "password", Icon: IoLockClosedOutline, title: "Change password", sub: "Update your login password", section: "password" },
                { key: "installApp", Icon: IoPhonePortraitOutline, title: "Install app", sub: "Add MoonStore to your home screen", section: "installApp" },
            ],
        },
        {
            label: "Support",
            show: true,
            rows: [
                { key: "channel", Icon: IoMegaphoneOutline, title: "Join our channel", sub: "Updates, selling tips and motivation on WhatsApp", onClick: handleWhatsappChannelButton },
                { key: "help", Icon: IoChatbubbleEllipsesOutline, title: "Need help?", sub: "Chat with us on WhatsApp", onClick: handleHelpButton },
            ],
        },
        {
            label: "",
            show: true,
            rows: [{ key: "delete", Icon: IoTrashOutline, title: "Delete account", sub: "Permanently remove your store", section: "delete", danger: true }],
        },
    ];

    return (
        <div className={styles.page}>
            <div className={activeSection ? `${styles.menuPane} ${styles.paneHidden}` : styles.menuPane}>
                {groups
                    .filter((group) => group.show)
                    .map((group) => (
                        <div key={group.label || "danger"} className={styles.group}>
                            {group.label ? <p className={styles.groupLabel}>{group.label}</p> : null}
                            <div className={styles.menuCard}>
                                {group.rows.map((row) => (
                                    <MenuRow
                                        key={row.key}
                                        Icon={row.Icon}
                                        title={row.title}
                                        sub={row.sub}
                                        danger={row.danger}
                                        disabled={row.disabled}
                                        active={row.section ? row.section === current : false}
                                        onClick={row.section ? () => setActiveSection(row.section) : row.onClick}
                                    />
                                ))}
                            </div>
                        </div>
                    ))}
            </div>

            <div className={activeSection ? styles.detailPane : `${styles.detailPane} ${styles.paneHidden}`}>
                <div className={styles.detailCard}>
                    <div className={styles.sectionHeader}>
                        <button className={styles.backBtn} onClick={goBack} aria-label="Back to settings">
                            <IoChevronBack />
                        </button>
                        <h2 className={current === "delete" ? `${styles.sectionTitle} ${styles.dangerText}` : styles.sectionTitle}>
                            {SECTION_TITLES[current]}
                        </h2>
                    </div>

                    {renderSection()}
                </div>
            </div>

                       {showDeleteWarning ? (
                <div className={styles.overlay}>
                    <div className={styles.popup}>
                        <h3 className={styles.popupTitle}>Are you sure?</h3>
                        <p className={styles.popupText}>
                            This will permanently delete your store, all your products, and all your categories. This action cannot be undone.
                        </p>

                        <div className={styles.field}>
                            <label className={styles.label} htmlFor="exitReason">
                                Why are you leaving?
                            </label>
                            <select
                                id="exitReason"
                                className={styles.input}
                                value={exitReason}
                                onChange={(e) => setExitReason(e.target.value)}
                            >
                                <option value="">Choose a reason</option>
                                <option value="no_sales">I am not getting enough sales</option>
                                <option value="too_expensive">The fees are too high</option>
                                <option value="too_complicated">It is too complicated to use</option>
                                <option value="other_platform">I found another platform</option>
                                <option value="closing_business">I am closing my business</option>
                                <option value="other">Something else</option>
                            </select>
                        </div>

                        <div className={styles.field}>
                            <label className={styles.label} htmlFor="deleteReason">
                                {exitReason === "other" ? "Tell us more (required)" : "Anything else you want to tell us? (optional)"}
                            </label>
                            <textarea
                                id="deleteReason"
                                className={styles.textarea}
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                                placeholder="Your feedback helps us improve..."
                                rows={3}
                            />
                        </div>

                        <div className={styles.field}>
                            <label className={styles.label} htmlFor="deletePassword">
                                Enter your password to confirm
                            </label>
                            <input
                                id="deletePassword"
                                className={styles.input}
                                type="password"
                                autoComplete="current-password"
                                value={deletePassword}
                                onChange={(e) => setDeletePassword(e.target.value)}
                                placeholder="Your password"
                            />
                        </div>

                        {reasonError ? <p className={styles.fieldBad}>{reasonError}</p> : null}

                        <div className={styles.popupButtons}>
                            <button className={styles.cancelButton} onClick={closeDeletePopup}>
                                Cancel
                            </button>
                            <button className={styles.confirmDeleteButton} onClick={handleDeleteAccount} disabled={deleteLoading}>
                                {deleteLoading ? "Deleting..." : "Yes, delete my account"}
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}

            {popup ? (
                <div className={styles.overlay}>
                    <div className={styles.popup}>
                        <h3 className={styles.popupTitle}>{popup.title}</h3>
                        <p className={styles.popupText}>{popup.text}</p>
                        <button className={styles.okBtn} onClick={closePopup}>
                            OK
                        </button>
                    </div>
                </div>
            ) : null}
        </div>
    );
};

export default StoreSettings;