import { Link, useNavigate } from "react-router-dom";
import styles from "./PrivacyPolicy.module.css";

const PrivacyPolicy = () => {
    const navigate = useNavigate();

    const handleBack = () => {
        if (window.history.length > 1) {
            navigate(-1);
        } else {
            navigate("/");
        }
    };

    return (
        <div className={styles.container}>

            <div className={styles.content}>
                <h1 className={styles.title}>Privacy Policy</h1>
                <p className={styles.updated}>Last updated: December 2026</p>

                <p className={styles.intro}>
                    MoonStore is committed to protecting your privacy.
                    This policy explains what personal information we
                    collect, how we use it, who we share it with, and
                    the steps we take to protect it when you use our
                    platform. It applies whether you are a Seller
                    managing a store or a Buyer placing an order
                    through a Seller's store.
                </p>

                <div className={styles.section}>
                    <h2 className={styles.sectionTitle}>1. Who We Are</h2>

                    <p className={styles.sectionText}>
                        MoonStore Branded Stores Technologies is the
                        registered business responsible for operating
                        MoonStore. MoonStore is our operating name.
                    </p>

                    <p className={styles.sectionText}>
                        MoonStore is a fashion e-commerce platform
                        built to provide a safer way to buy and sell
                        fashion online. Sellers can create their own
                        branded stores, display products, receive
                        orders and communicate with Buyers through
                        the platform's order chat.
                    </p>

                    <p className={styles.sectionText}>
                        Our marketplace discovery feature is still
                        being developed and is not yet available.
                        For now, Buyers can shop through individual
                        Seller stores and product links.
                    </p>

                    <p className={styles.sectionText}>
                        Payments made through MoonStore's official
                        payment process are handled through EscrowPay
                        and its banking partner, Rubies Microfinance
                        Bank Limited. Your payment is held by Rubies
                        Microfinance Bank, licensed by the Central
                        Bank of Nigeria, and released to the seller
                        once you confirm delivery. EscrowPay is not
                        a bank and does not hold your money.
                    </p>
                </div>

                <div className={styles.section}>
                    <h2 className={styles.sectionTitle}>
                        2. Information We Collect
                    </h2>

                    <p className={styles.sectionText}>
                        <strong>Seller information.</strong> When a
                        Seller registers and uses MoonStore, we collect
                        information such as their business name, email
                        address, password, WhatsApp number, phone
                        number, business address, bank account details
                        for receiving payouts, and delivery options
                        configured for their store.
                    </p>

                    <p className={styles.sectionText}>
                        We store only the last 4 digits of a Seller's
                        payout account number, the bank name and the
                        account name, plus a scrambled code that lets us
                        check it is the same account. The full number
                        is held by EscrowPay for payouts.
                    </p>

                    <p className={styles.sectionText}>
                        <strong>Buyer information.</strong> When a
                        Buyer places an order, we collect information
                        such as their name, email address, phone
                        number, delivery address, city, and delivery
                        zone selection. Buyers do not need to create
                        a full MoonStore account before placing an
                        order. Their orders are associated with their
                        email address and session information.
                    </p>

                    <p className={styles.sectionText}>
                        <strong>Identity verification.</strong> Our
                        payment partner, EscrowPay, requires identity
                        verification to support the payment process.
                        Sellers provide their identity information
                        for payout account setup. Buyers provide
                        theirs to support refunds to the bank account
                        used to make a payment when a refund is
                        necessary.
                    </p>

                    <p className={styles.sectionText}>
                        This identity verification is carried out
                        by third parties (EscrowPay and its
                        verification provider), not by MoonStore.
                        By continuing, you agree that your identity
                        details are shared with them for this purpose.
                    </p>

                    <p className={styles.sectionText}>
                        For this verification, your National
                        Identification Number (NIN) and date of birth
                        are sent to EscrowPay. MoonStore does not
                        store or log your NIN or date of birth.
                        We retain only the verification reference
                        number provided by EscrowPay and the
                        verification result. We do not request
                        your BVN as part of this process.
                    </p>

                    <p className={styles.sectionText}>
                        <strong>Order information.</strong> When
                        an order is placed, we keep a record of
                        the product details at the time of purchase.
                        This includes the product name, price, image,
                        colour, size, and quantity. These records
                        help us identify what was ordered if a
                        question or dispute arises.
                    </p>

                    <p className={styles.sectionText}>
                        <strong>Delivery information.</strong> When
                        a Seller marks an order as shipped, MoonStore
                        generates a parcel code and sends it to both
                        the Buyer and Seller through their order chat.
                        The Seller writes the code on the package.
                        The Buyer can compare the code on the package
                        with the one received in the chat and enter
                        it to confirm receipt of the correct parcel.
                    </p>

                    <p className={styles.sectionText}>
                        <strong>Chats and platform activity.</strong>
                        We collect messages and images sent through
                        order chats. Images sent in chat are
                        compressed. We also collect session
                        information and basic analytics, such as
                        store visits, product clicks, where a visit
                        came from, and sales performance. These are
                        linked to a random session code, not to your
                        name. This helps us operate MoonStore and
                        gives Sellers information about how their
                        stores are performing.
                    </p>

                    <p className={styles.sectionText}>
                        <strong>Notifications.</strong> If you turn on
                        app notifications, your browser gives us an
                        anonymous notification address for your phone
                        or browser. We use it only to tell you about
                        your orders, payments and disputes.
                    </p>

                    <p className={styles.sectionText}>
                        <strong>Your email.</strong> If you save your
                        email while shopping, we keep it with your
                        orders and with the store you were visiting.
                        Sellers cannot see it through MoonStore.
                    </p>
                </div>

                <div className={styles.section}>
                    <h2 className={styles.sectionTitle}>
                        3. How We Use Your Information
                    </h2>

                    <p className={styles.sectionText}>
                        We use Seller information to create and
                        manage stores, display products, process
                        orders, arrange payouts, and communicate
                        about Seller accounts.
                    </p>

                    <p className={styles.sectionText}>
                        We use Buyer information to process orders,
                        send order updates, provide delivery
                        information, send delivery PINs and other
                        notifications, and handle reported issues
                        or disputes.
                    </p>

                    <p className={styles.sectionText}>
                        A payment fee is added when a Buyer pays. It is
                        charged by our payment partner, is shown before
                        the Buyer pays, and is not refundable.
                    </p>

                    <p className={styles.sectionText}>
                        We send identity information to EscrowPay
                        for the verification and payment-related
                        purposes explained in this policy. MoonStore
                        keeps the verification reference and result,
                        not the NIN or date of birth.
                    </p>

                    <p className={styles.sectionText}>
                        We also use information to maintain platform
                        security, prevent misuse, investigate
                        reported activity, and improve MoonStore.
                        We do not sell your personal information
                        to third parties. We do not use your email
                        or phone number for marketing, and we do not
                        let Sellers send marketing through MoonStore.
                    </p>
                </div>

                <div className={styles.section}>
                    <h2 className={styles.sectionTitle}>
                        4. Who Can See Your Information
                    </h2>

                    <p className={styles.sectionText}>
                        When you place an order, the Seller receives
                        the information needed to process and deliver
                        it. This includes your name, delivery address,
                        phone number, and messages in the order chat.
                        Sellers cannot currently see Buyers' email
                        addresses through MoonStore.
                    </p>

                    <p className={styles.sectionText}>
                        Buyers can see the name and phone number of
                        the delivery person entered by the Seller
                        when marking an order as shipped.
                    </p>

                    <p className={styles.sectionText}>
                        MoonStore support may access order
                        conversations when a conversation is
                        reported or an order is disputed, so that
                        we can review the matter.
                    </p>

                    <p className={styles.sectionText}>
                        We also keep records of disputes raised
                        by and against Buyers and Sellers to help
                        identify repeated misuse of the platform
                        and review reported issues.
                    </p>

                    <p className={styles.sectionText}>
                        Some information is shared with third-party
                        service providers that help us operate
                        MoonStore. These providers receive the
                        information needed to perform their
                        services, as explained in the Third-Party
                        Services section of this policy.
                    </p>
                </div>

                <div className={styles.section}>
                    <h2 className={styles.sectionTitle}>
                        5. Images and Files
                    </h2>

                    <p className={styles.sectionText}>
                        Product images and store logos uploaded by
                        Sellers are stored using Cloudinary. These
                        images and logos are publicly visible on
                        the relevant storefronts and product
                        listings.
                    </p>

                    <p className={styles.sectionText}>
                        Images shared in order chats are used for
                        communication and order-related purposes.
                        These images are compressed before storage.
                    </p>
                </div>

                <div className={styles.section}>
                    <h2 className={styles.sectionTitle}>
                        6. Data Security
                    </h2>

                    <p className={styles.sectionText}>
                        We take steps to protect the information
                        handled through MoonStore. Seller passwords
                        are hashed and are not stored in plain text.
                        Data is transmitted over secure HTTPS
                        connections.
                    </p>

                    <p className={styles.sectionText}>
                        Your NIN and date of birth are sent to
                        EscrowPay for identity verification and
                        are not stored or logged by MoonStore.
                        We retain only the verification reference
                        number and result.
                    </p>

                    <p className={styles.sectionText}>
                        Payment notifications received from our
                        escrow provider are cryptographically
                        verified before we rely on them.
                    </p>

                    <p className={styles.sectionText}>
                        Delivery PINs have a limited number of
                        verification attempts per hour to reduce
                        unauthorised use. Bank account numbers
                        shared in order chat are automatically
                        blocked.
                    </p>

                    <p className={styles.sectionText}>
                        While we take steps to protect information,
                        no method of transmitting or storing
                        information online can be guaranteed
                        to be completely secure.
                    </p>
                </div>

                <div className={styles.section}>
                    <h2 className={styles.sectionTitle}>
                        7. Third-Party Services
                    </h2>

                    <p className={styles.sectionText}>
                        MoonStore works with third-party service
                        providers to operate the platform and
                        provide its features. Identity verification
                        and the holding of payment funds are carried
                        out by third parties, not by MoonStore.
                        These providers include:
                    </p>

                    <p className={styles.sectionText}>
                        <strong>
                            EscrowPay and Rubies Microfinance Bank
                            Limited:
                        </strong>{" "}
                        EscrowPay arranges the escrow payment
                        process and carries out related identity
                        verification. EscrowPay is not a bank and
                        does not hold your money. Rubies
                        Microfinance Bank Limited, a microfinance
                        bank licensed by the Central Bank of
                        Nigeria (CBN), holds the funds until they
                        are released to the seller once the buyer
                        confirms delivery, or refunded.
                    </p>

                    <p className={styles.sectionText}>
                        <strong>Prembly:</strong> Used by EscrowPay
                        for identity verification. MoonStore sends
                        identity information to EscrowPay and does
                        not interact directly with Prembly for
                        this verification process.
                    </p>

                    <p className={styles.sectionText}>
                        <strong>Cloudinary:</strong> Used to store
                        and deliver product images and store logos.
                    </p>

                    <p className={styles.sectionText}>
                        <strong>MongoDB Atlas:</strong> Used to
                        host and manage MoonStore's database.
                    </p>

                    <p className={styles.sectionText}>
                        <strong>Vercel and Railway:</strong> Used
                        to host parts of the MoonStore website
                        and server infrastructure.
                    </p>

                    <p className={styles.sectionText}>
                        <strong>Resend:</strong> Used to send
                        transactional emails, including relevant
                        account and order notifications.
                    </p>

                    <p className={styles.sectionText}>
                        <strong>Google, Apple and Mozilla:</strong> If you
                        turn on app notifications, your browser or phone
                        uses their notification services to deliver them.
                        They receive an anonymous notification address and
                        the message. Our notifications never contain names,
                        amounts or addresses.
                    </p>

                    <p className={styles.sectionText}>
                        <strong>Google Fonts:</strong> Our pages load the
                        Inter font from Google, so your device address is
                        shared with Google when a page loads.
                    </p>
                </div>

                <div className={styles.section}>
                    <h2 className={styles.sectionTitle}>
                        8. Data Retention and Account Deletion
                    </h2>

                    <p className={styles.sectionText}>
                        We keep information for as long as it is
                        needed to operate MoonStore, provide the
                        services requested, and handle relevant
                        account, order, payment, or dispute
                        activities.
                    </p>

                    <p className={styles.sectionText}>
                        When a Seller requests account deletion,
                        their store, products, categories, and
                        conversations are deleted. A Seller
                        cannot delete their account while an
                        order still has money held in escrow.
                    </p>

                    <p className={styles.sectionText}>
                        We retain a limited account-deletion
                        record to understand why Sellers leave
                        MoonStore. This record contains the
                        Seller's business name, email address,
                        WhatsApp number, reason for deleting
                        the account, and date of deletion.
                    </p>

                    <p className={styles.sectionText}>
                        Other Seller account information is
                        deleted as part of the account deletion
                        process, subject to information that
                        must be retained under applicable law
                        or is needed to handle an ongoing
                        order, payment, or dispute.
                    </p>

                    <p className={styles.sectionText}>
                        When a Buyer asks us to delete their
                        data, we remove their name, email, phone
                        number, delivery address and chat
                        messages from their orders. We keep the
                        payment, order and dispute records
                        without those personal details, where
                        the law or an unfinished order requires
                        it. We cannot do this while money is
                        still held for an order or a dispute is
                        open.
                    </p>

                    <p className={styles.sectionText}>
                        We keep your privacy requests, and a
                        note of what we did, so we can show that
                        we answered them.
                    </p>
                </div>

                <div className={styles.section}>
                    <h2 className={styles.sectionTitle}>
                        9. Your Rights
                    </h2>

                    <p className={styles.sectionText}>
                        You can ask us what personal information
                        we hold about you, who it was shared with,
                        and ask for it to be corrected or deleted.
                        Use our{" "}
                        <Link className={styles.inlineLink} to="/privacy-request">
                            privacy request form
                        </Link>
                        . We reply to every request.
                    </p>

                    <p className={styles.sectionText}>
                        Sellers can also download a copy of their
                        data from their dashboard.
                    </p>

                    <p className={styles.sectionText}>
                        You can ask us to stop sending you
                        messages. If you are not satisfied with
                        how we handled your personal data, you
                        can complain to the Nigeria Data
                        Protection Commission.
                    </p>

                    <p className={styles.sectionText}>
                        Sellers can update their store information
                        through their dashboard settings and
                        request permanent account deletion,
                        subject to the account deletion
                        conditions described in this policy.
                    </p>

                    <p className={styles.sectionText}>
                        Buyers can report an order conversation
                        to MoonStore support or raise a dispute
                        through the order chat. Reporting an
                        issue may pause the release of held
                        funds while the matter is reviewed.
                    </p>

                    <p className={styles.sectionText}>
                        Some information may need to be retained
                        where required by applicable law or
                        where necessary to handle an ongoing
                        order, payment, or dispute.
                    </p>
                </div>

                <div className={styles.section}>
                    <h2 className={styles.sectionTitle}>
                        10. Changes to This Policy
                    </h2>

                    <p className={styles.sectionText}>
                        We may update this Privacy Policy from
                        time to time. The date at the top of
                        this page shows when it was last
                        updated. We encourage users to review
                        this page periodically to stay informed
                        about how their information is handled.
                    </p>
                </div>

                <div className={styles.section}>
                    <h2 className={styles.sectionTitle}>
                        11. Contact Us
                    </h2>

                    <p className={styles.sectionText}>
                        If you have questions about this Privacy
                        Policy or how we handle your personal
                        information, contact us via WhatsApp
                        at +2349126664419.
                    </p>
                </div>
            </div>
        </div>
    );
};

export default PrivacyPolicy;