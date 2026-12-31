const hasText = value => typeof value === "string" && value.trim().length >= 2;
const validPhone = value => typeof value === "string" && /^\+?[0-9\s()-]{10,20}$/.test(value.trim());

export function buildCustomerOnboarding(customer = {}, recognition = null) {
    const aquariumProfile = customer.aquariumProfile || {};
    const interestsSelected =
        (aquariumProfile.favoriteCategories || []).length > 0 ||
        (aquariumProfile.aquariumStyles || []).length > 0;
    const contactDetailsComplete =
        hasText(customer.name) &&
        validPhone(customer.phone) &&
        customer.emailVerified === true;
    const addressSaved = Array.isArray(customer.addresses) && customer.addresses.length > 0;
    const aquariumSetupAdded = Array.isArray(customer.aquariumShowcase) && customer.aquariumShowcase.length > 0;
    const firstPurchaseComplete = recognition?.progress?.hasQualifyingPurchase === true;
    const savedFavourite = Array.isArray(customer.savedProductIds) && customer.savedProductIds.length > 0;

    const profileSteps = [
        {
            id: "contact",
            title: "Complete your contact details",
            description: "Keep your name and mobile number ready for order updates.",
            completed: contactDetailsComplete,
            action: "profile"
        },
        {
            id: "interests",
            title: "Choose your aquarium interests",
            description: "Select the fish, plants and aquarium styles you enjoy.",
            completed: interestsSelected,
            action: "interests"
        },
        {
            id: "address",
            title: "Save a delivery address",
            description: "Make your next checkout quicker with a saved address.",
            completed: addressSaved,
            action: "addresses"
        }
    ];
    const completedProfileSteps = profileSteps.filter(step => step.completed).length;

    const checklist = [
        ...profileSteps,
        {
            id: "favourite",
            title: "Save a favourite",
            description: "Keep a product in your collection to revisit later.",
            completed: savedFavourite,
            action: "shop",
            optional: true
        },
        {
            id: "aquarium",
            title: "Add your aquarium setup",
            description: "Start your aquarium showcase; approved setups can earn recognition.",
            completed: aquariumSetupAdded,
            action: "aquarium",
            optional: true
        },
        {
            id: "first_purchase",
            title: "Complete your first purchase",
            description: "Your first verified purchase unlocks the First Purchase milestone.",
            completed: firstPurchaseComplete,
            action: "shop"
        }
    ];

    return {
        profileCompletion: {
            percentage: Math.round((completedProfileSteps / profileSteps.length) * 100),
            completed: completedProfileSteps,
            total: profileSteps.length,
            steps: profileSteps
        },
        checklist,
        milestones: {
            accountVerified: customer.emailVerified === true,
            interestsSelected,
            firstFavouriteSaved: savedFavourite,
            deliveryAddressSaved: addressSaved,
            aquariumShowcaseStarted: aquariumSetupAdded,
            firstPurchaseComplete
        }
    };
}
