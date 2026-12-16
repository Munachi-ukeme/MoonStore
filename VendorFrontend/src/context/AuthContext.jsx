
import { createContext, useContext, useState, useEffect } from "react";

const AuthContext = createContext();
export const AuthProvider = ({ children }) =>{

   const [seller, setSeller] = useState(null);
    const [loading, setLoading] = useState(true); 

    useEffect(() => {
        const restoreSession = async () => {
            try {
                const stored = localStorage.getItem("seller");
                if (stored) {
                    // Show the cached copy immediately so the UI doesn't flash empty
                    setSeller(JSON.parse(stored));
                }
            } catch (err) {
                console.error("Failed to parse seller session data:", err);
            }

            const token = localStorage.getItem("token");
            if (token) {
                // Then quietly replace it with the real, current data from the
                // database — this is what makes admin changes (like verifying
                // a subaccount) show up on refresh without needing to log out
                const { getCurrentSeller } = await import("../api/api");
                const result = await getCurrentSeller();
                if (!result.error && result.seller) {
                    localStorage.setItem("seller", JSON.stringify(result.seller));
                    setSeller(result.seller);
                }
            }

            setLoading(false);
        };

        restoreSession();
    }, []);

    // Called after a successful login
  // Saves the token and seller data to localStorage AND to state
  const login = (token, sellerData) => {
    localStorage.setItem("token", token);
    localStorage.setItem("seller", JSON.stringify(sellerData));
    setSeller(sellerData);
  };

  // Called when seller clicks logout
  // Clears everything from localStorage AND from state
  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("seller");
    setSeller(null); 
  };

    // updates seller data in state and localStorage without full logout
    const updateSeller = (newSellerData) =>{
      const updatedSeller = {...seller, ...newSellerData};
      localStorage.setItem("seller", JSON.stringify(updatedSeller));
      setSeller(updatedSeller);
    };


  const isAuthenticated = !!seller; 

  return(
    <AuthContext.Provider value={{ seller, isAuthenticated, login, logout, updateSeller, loading }}>
        {children}
    </AuthContext.Provider> 
  );
};

export const useAuth = () =>{ 
    return useContext(AuthContext); // This is how other components will access the auth context
}