import React, { useState } from 'react';
import { X, Phone, ShieldCheck, ArrowRight, User, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, onSuccess }) => {
  const { loginCustomerWithPhone } = useAuth();

  const [phone, setPhone] = useState('01700112233');
  const [name, setName] = useState('Tanvir Ahmed');
  const [otp, setOtp] = useState('1234');
  const [isOtpSent, setIsOtpSent] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  if (!isOpen) return null;

  const handleSendOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone.trim()) return;
    setIsOtpSent(true);
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      await loginCustomerWithPhone(phone.trim(), name.trim());
      setIsLoading(false);
      onClose();
      if (onSuccess) onSuccess();
    } catch {
      setIsLoading(false);
      alert('Login failed. Please check credentials.');
    }
  };

  const handleQuickDemoCustomer = async (demoPhone: string, demoName: string) => {
    setIsLoading(true);
    try {
      await loginCustomerWithPhone(demoPhone, demoName);
      setIsLoading(false);
      onClose();
      if (onSuccess) onSuccess();
    } catch {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div onClick={onClose} className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs animate-in fade-in" />

      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-100 p-6 sm:p-8 z-10 animate-in zoom-in-95 duration-150">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-1.5 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center mb-6">
          <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center mx-auto mb-3">
            <Phone className="w-6 h-6" />
          </div>
          <h3 className="text-xl font-extrabold text-slate-900">Sign In or Register</h3>
          <p className="text-xs text-slate-500 mt-1">
            Access your orders, live tracking, reward points & warranty cards.
          </p>
        </div>

        {!isOtpSent ? (
          <form onSubmit={handleSendOtp} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Your Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Tanvir Ahmed"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-hidden focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number (Bangladesh)</label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01700112233"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-hidden focus:border-indigo-500"
              />
            </div>

            <button
              type="submit"
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2 text-sm shadow-md shadow-indigo-200 transition-colors cursor-pointer"
            >
              <span>Continue with Phone OTP</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerify} className="space-y-4">
            <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl text-xs text-emerald-800">
              OTP code sent to <strong>{phone}</strong>. (Simulated code: <strong>1234</strong>)
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">4-Digit Security PIN</label>
              <input
                type="text"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-center tracking-widest font-black text-lg text-slate-900 focus:outline-hidden focus:border-indigo-500"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2 text-sm shadow-md transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isLoading ? 'Verifying...' : 'Verify & Enter Store'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsOtpSent(false)}
              className="w-full text-center text-xs text-slate-500 hover:text-slate-800"
            >
              Change Phone Number
            </button>
          </form>
        )}

        {/* 1-Click Demo Customer Quick Switcher */}
        <div className="mt-6 pt-5 border-t border-slate-100">
          <p className="text-[11px] font-semibold text-slate-600 mb-2 text-center uppercase tracking-wider">
            Fast 1-Click Demo Profiles
          </p>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              onClick={() => handleQuickDemoCustomer('01700112233', 'Tanvir Ahmed')}
              className="p-2.5 rounded-xl border border-slate-200 hover:border-indigo-500 hover:bg-indigo-50/50 text-left transition-all"
            >
              <span className="font-bold block text-slate-900">Tanvir Ahmed</span>
              <span className="text-[10px] text-amber-600 font-semibold">Silver • 1,250 pts</span>
            </button>

            <button
              onClick={() => handleQuickDemoCustomer('01811445566', 'Nusrat Jahan')}
              className="p-2.5 rounded-xl border border-slate-200 hover:border-indigo-500 hover:bg-indigo-50/50 text-left transition-all"
            >
              <span className="font-bold block text-slate-900">Nusrat Jahan</span>
              <span className="text-[10px] text-amber-600 font-semibold">Gold • 3,400 pts</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
