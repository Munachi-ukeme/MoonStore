// what each dispute type means, shown to the admin on the disputes list and the dispute page
export const CATEGORY_LABELS = {
    not_received: "Buyer says: not received",
    wrong_item: "Buyer says: wrong item",
    damaged: "Buyer says: damaged on arrival",
    not_as_described: "Buyer says: not as described",
    buyer_unreachable: "Seller says: buyer could not be reached",
    buyer_refused: "Seller says: buyer refused the parcel",
    wrong_address: "Seller says: wrong address or phone",
    other: "Other",
};

export const RESOLUTION_LABELS = {
    released_to_seller: "Money released to the seller",
    refunded_to_buyer: "Money refunded to the buyer",
};