import { useState } from 'react';

export const AuthModal = ({ isOpen, onLoginSuccess }) => {
    const [isLogin, setIsLogin] = useState(true);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [fullName, setFullName] = useState('');
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(false);

    if (!isOpen) return null;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError(null);
        setLoading(true);

        try {
            const payload = {
                action: isLogin ? 'login' : 'register',
                email: email,
                password: password,
            };

            // Only add full_name if registering
            if (!isLogin) {
                payload.full_name = fullName;
            }

            const response = await fetch('http://localhost/spendwise-backend/api/auth.php', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(payload),
            });

            const result = await response.json();
            console.log("Backend Response:", result);

            if (response.ok && result.status === 'success') {
                const userData = {
                    user_id: result.user_id || result.data?.user_id || 1,
                    full_name: result.full_name || (isLogin ? 'User' : fullName),
                    token: result.token || 'dummy_token'
                };
                
                // Save session data safely to browser storage
                localStorage.setItem('full_name', userData.full_name);
                localStorage.setItem('user_id', userData.user_id);
                
                if (onLoginSuccess) {
                    onLoginSuccess(userData);
                }
            } else {
                throw new Error(result.message || 'Authentication failed.');
            }
        } catch (err) {
            console.error('Auth Error:', err);
            setError(err.message || 'Failed to connect to backend server. Ensure XAMPP Apache is running.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 flex items-center justify-center bg-slate-900 z-50">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-8">
                
                <div className="flex flex-col items-center mb-8">
                    <div className="w-12 h-12 bg-teal-100 text-teal-600 rounded-full flex items-center justify-center font-bold text-xl mb-4">
                        S
                    </div>
                    <h2 className="text-2xl font-bold text-slate-900">
                        {isLogin ? 'Welcome Back' : 'Create an Account'}
                    </h2>
                    <p className="text-sm text-slate-500 mt-1">
                        {isLogin ? 'Sign in to access your financial dashboard' : 'Join SpendWise to manage your finances'}
                    </p>
                </div>

                {error && (
                    <div className="mb-6 p-3 bg-red-50 text-red-600 text-sm rounded-lg flex items-center gap-2 border border-red-100">
                        <span className="font-semibold text-red-500">ⓘ</span>
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="flex flex-col gap-5">
                    
                    {!isLogin && (
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                                Full Name
                            </label>
                            <input
                                type="text"
                                value={fullName}
                                onChange={(e) => setFullName(e.target.value)}
                                required
                                className="px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white transition-all text-slate-700"
                                placeholder="John Doe"
                            />
                        </div>
                    )}

                    <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Email Address
                        </label>
                        <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            className="px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white transition-all text-slate-700"
                            placeholder="you@example.com"
                        />
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Password
                        </label>
                        <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            className="px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white transition-all text-slate-700"
                            placeholder="••••••••"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="mt-2 w-full py-3 px-4 bg-teal-600 hover:bg-teal-700 text-white font-medium rounded-xl transition-colors flex justify-center items-center gap-2 disabled:opacity-70"
                    >
                        {loading ? 'Processing...' : (isLogin ? 'Sign In To Dashboard →' : 'Create Account →')}
                    </button>
                </form>

                <div className="mt-8 text-center">
                    <button
                        type="button"
                        onClick={() => {
                            setIsLogin(!isLogin);
                            setError(null);
                        }}
                        className="text-sm text-slate-600 hover:text-teal-600 transition-colors"
                    >
                        {isLogin ? "Don't have an account? Sign Up" : "Already have an account? Sign In"}
                    </button>
                </div>
                
            </div>
        </div>
    );
};