import StoreSettings from "../sellerComponent/StoreSettings";
import MyDataCard from "./MyDataCard";
import styles from "./SettingsPage.module.css";

function SettingsPage() {
    return(
        <div className={styles.container}>
            <StoreSettings />
            <MyDataCard />
        </div>
    );
}

export default SettingsPage;