import { Link } from "react-router-dom";
import styles from "./Footer.module.css";

const LEGAL_LINKS = [
    { to: "/aboutus", label: "About Us" },
    { to: "/privacypolicy", label: "Privacy Policy" },
    { to: "/termsofservice", label: "Terms of Service" },
    { to: "/acceptableusepolicy", label: "Acceptable Use Policy" },
    { to: "/refund-rules", label: "Refund Rules" },
];

const Footer = ({ store }) => {
    return (
        <footer className={styles.footer}>
            <div className={styles.inner}>
                <div className={styles.about}>
                    {store?.logo ? (
                        <img src={store.logo} alt={`${store?.businessName || "Store"} logo`} className={styles.logo} />
                    ) : null}

                    {store?.businessName ? <h3 className={styles.businessName}>{store.businessName}</h3> : null}

                    {store?.tagline ? <p className={styles.tagline}>{store.tagline}</p> : null}
                </div>

                <div className={styles.contact}>
                    <p className={styles.heading}>Contact</p>

                    {store?.whatsappNumber ? (
                        <a
                            href={`https://wa.me/${store.whatsappNumber.replace(/\D/g, "")}`}
                            className={styles.contactLink}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            WhatsApp: {store.whatsappNumber}
                        </a>
                    ) : null}

                    {store?.phoneNumber ? (
                        <a href={`tel:${store.phoneNumber}`} className={styles.contactLink}>
                            Call: {store.phoneNumber}
                        </a>
                    ) : null}

                    {store?.address ? <p className={styles.address}>{store.address}</p> : null}
                </div>

                <nav className={styles.legal} aria-label="Footer navigation">
                    <p className={styles.heading}>Help and policies</p>

                    {LEGAL_LINKS.map((link) => (
                        <Link key={link.to} className={styles.legalLink} to={link.to}>
                            {link.label}
                        </Link>
                    ))}
                </nav>
            </div>

            <p className={styles.poweredBy}>
                Powered by <span className={styles.moonstore}>MoonStore</span>
            </p>
        </footer>
    );
};

export default Footer;