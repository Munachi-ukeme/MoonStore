import styles from "./HeroSection.module.css";

const HeroSection = ({ store }) => {
    // no banner uploaded yet: show nothing
    if (!store?.bannerImage) {
        return null;
    }

    return (
        <div className={styles.hero}>
            <img src={store.bannerImage} alt={store?.businessName} className={styles.bannerImage} />
        </div>
    );
};

export default HeroSection;