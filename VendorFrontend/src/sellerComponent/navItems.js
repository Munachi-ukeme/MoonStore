import {
    IoHomeOutline,
    IoHome,
    IoReceiptOutline,
    IoReceipt,
    IoShirtOutline,
    IoShirt,
    IoSettingsOutline,
    IoSettings,
} from "react-icons/io5";

// one list for the sidebar and the bottom tab bar, so they never disagree
export const NAV_ITEMS = [
    {
        key: "home",
        label: "Home",
        to: "/dashboard",
        Icon: IoHomeOutline,
        ActiveIcon: IoHome,
        needsPayout: false,
        isActive: (path) => path === "/dashboard",
    },
    {
        key: "orders",
        label: "Orders",
        to: "/dashboard/inbox",
        Icon: IoReceiptOutline,
        ActiveIcon: IoReceipt,
        needsPayout: false,
        isActive: (path) => path.startsWith("/dashboard/inbox") || path.startsWith("/dashboard/chat"),
    },
    {
        key: "products",
        label: "Products",
        to: "/dashboard/products",
        Icon: IoShirtOutline,
        ActiveIcon: IoShirt,
        needsPayout: true,
        // categories live inside Products
        isActive: (path) => path.startsWith("/dashboard/products") || path.startsWith("/dashboard/categories"),
    },
    {
        key: "settings",
        label: "Settings",
        to: "/dashboard/settings",
        Icon: IoSettingsOutline,
        ActiveIcon: IoSettings,
        needsPayout: false,
        isActive: (path) => path.startsWith("/dashboard/settings"),
    },
];

export const getPageTitle = (path) => {
    const item = NAV_ITEMS.find((entry) => entry.isActive(path));
    return item ? item.label : "Home";
};

export const FEEDBACK_LINK = (businessName) =>
    `https://wa.me/2349126664419?text=${encodeURIComponent(`Feedback from ${businessName || "a seller"}: `)}`;