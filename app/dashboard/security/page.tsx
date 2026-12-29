"use client";

import { useState, useEffect } from "react";
import { changePassword, fetchUserProfile, initiateSetPassword, setPassword, type UserProfile } from "@/lib/api";
import { useToast } from "@/hooks/useToast";
import { Eye, EyeOff, Shield, Save, Info, Mail } from "lucide-react";

const inputClass = "w-full p-2 sm:p-3 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent text-sm sm:text-base pr-10 bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-gray-500";

export default function SecurityPage() {
  const { toast, toasts } = useToast();
  const [formData, setFormData] = useState({
    old_password: "",
    new_password: "",
    confirm_password: "",
  });
  const [showPasswords, setShowPasswords] = useState({
    old: false, new: false, confirm: false,
  });
  const [loading, setLoading] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  // Set Password (Google-only accounts): a code must be emailed first.
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [sendingCode, setSendingCode] = useState(false);

  useEffect(() => {
    fetchUserProfile()
      .then(setUser)
      .catch(console.error)
      .finally(() => setProfileLoading(false));
  }, []);

  const hasPassword = profileLoading ? null : (user?.has_password ?? false);


  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const togglePasswordVisibility = (field: "old" | "new" | "confirm") => {
    setShowPasswords({ ...showPasswords, [field]: !showPasswords[field] });
  };

  const sendCode = async () => {
    setSendingCode(true);
    try {
      await initiateSetPassword();
      setCodeSentTo(user?.email ?? "your email");
      setOtpCode("");
      toast("We sent a 6-digit code to your email");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not send the code");
    } finally {
      setSendingCode(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.new_password !== formData.confirm_password) {
      toast("New passwords don't match");
      return;
    }
    if (formData.new_password.length < 8) {
      toast("New password must be at least 8 characters");
      return;
    }
    if (hasPassword === false && !/^\d{6}$/.test(otpCode)) {
      toast("Enter the 6-digit code from your email");
      return;
    }
    setLoading(true);
    try {
      if (hasPassword === false) {
        await setPassword({ otp_code: otpCode, new_password: formData.new_password });
        toast("Password set! You can now sign in with your email and password, or with Google.");
        setCodeSentTo(null);
        setOtpCode("");
        setUser(await fetchUserProfile());
      } else {
        await changePassword({
          old_password: formData.old_password,
          new_password: formData.new_password,
        });
        toast("Password changed successfully!");
      }
      setFormData({ old_password: "", new_password: "", confirm_password: "" });
    } catch (error) {
      toast(error instanceof Error ? error.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-2 sm:p-4 lg:p-6 max-w-2xl mx-auto space-y-4 sm:space-y-6">
      <div className="flex items-center gap-3 mb-4 sm:mb-6">
        <Shield className="w-6 h-6 sm:w-8 sm:h-8 text-orange-500" />
        <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-gray-800 dark:text-white">
          Security
        </h1>
      </div>

      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg p-3 sm:p-4 lg:p-6">
        <h2 className="text-lg sm:text-xl font-semibold text-gray-800 dark:text-white mb-4 sm:mb-6">
          {hasPassword === false ? "Set Password" : "Change Password"}
        </h2>

        {hasPassword === false && (
          <div className="flex items-start gap-3 p-3 sm:p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-700 rounded-lg mb-2">
            <Info className="w-5 h-5 text-blue-500 mt-0.5 shrink-0" />
            <p className="text-sm text-blue-700 dark:text-blue-300">
              Your account uses Google Sign-In and has no password yet. To add one, we&apos;ll email you a
              6-digit code to confirm it&apos;s you. You can keep signing in with Google afterwards.
            </p>
          </div>
        )}

        {hasPassword === false && !codeSentTo ? (
          <button
            type="button"
            onClick={sendCode}
            disabled={sendingCode}
            className="w-full flex items-center justify-center gap-2 bg-orange-500 hover:bg-orange-600 disabled:bg-gray-400 text-white p-2 sm:p-3 rounded-lg font-medium transition text-sm sm:text-base mt-4"
          >
            <Mail className="w-4 h-4" />
            {sendingCode ? "Sending code..." : "Email me a code"}
          </button>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-6">
          {hasPassword === false && codeSentTo && (
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Code sent to {codeSentTo}
            </label>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              required
              className={`${inputClass} tracking-[0.5em] font-mono`}
              placeholder="000000"
            />
            <button
              type="button"
              onClick={sendCode}
              disabled={sendingCode}
              className="mt-2 text-sm text-orange-500 hover:text-orange-600 disabled:text-gray-400"
            >
              {sendingCode ? "Sending..." : "Didn't get it? Send a new code"}
            </button>
          </div>
          )}

          {hasPassword === true && (
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Current Password
            </label>
            <div className="relative">
              <input
                type={showPasswords.old ? "text" : "password"}
                name="old_password"
                value={formData.old_password}
                onChange={handleChange}
                required
                className={inputClass}
                placeholder="Enter current password"
              />
              <button
                type="button"
                onClick={() => togglePasswordVisibility("old")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
              >
                {showPasswords.old ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              New Password
            </label>
            <div className="relative">
              <input
                type={showPasswords.new ? "text" : "password"}
                name="new_password"
                value={formData.new_password}
                onChange={handleChange}
                required
                minLength={8}
                className={inputClass}
                placeholder="Enter new password"
              />
              <button
                type="button"
                onClick={() => togglePasswordVisibility("new")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
              >
                {showPasswords.new ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Confirm New Password
            </label>
            <div className="relative">
              <input
                type={showPasswords.confirm ? "text" : "password"}
                name="confirm_password"
                value={formData.confirm_password}
                onChange={handleChange}
                required
                className={inputClass}
                placeholder="Confirm new password"
              />
              <button
                type="button"
                onClick={() => togglePasswordVisibility("confirm")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
              >
                {showPasswords.confirm ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 bg-orange-500 hover:bg-orange-600 disabled:bg-gray-400 text-white p-2 sm:p-3 rounded-lg font-medium transition text-sm sm:text-base"
          >
            {loading ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            {loading ? "Saving..." : hasPassword === false ? "Set Password" : "Change Password"}
          </button>
        </form>
        )}

        <div className="mt-6 p-3 sm:p-4 bg-gray-50 dark:bg-gray-800 rounded-lg">
          <h3 className="font-medium text-gray-800 dark:text-gray-200 mb-2 text-sm sm:text-base">
            Password Tips:
          </h3>
          <ul className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 space-y-1">
            <li>• Use at least 8 characters</li>
            <li>• Include uppercase and lowercase letters</li>
            <li>• Add numbers and special characters</li>
            <li>• Avoid common words or personal information</li>
          </ul>
        </div>
      </div>

      <div className="fixed top-2 right-2 sm:top-4 sm:right-4 space-y-2 z-50">
        {toasts.map((message, index) => (
          <div
            key={index}
            className="bg-green-500 text-white px-3 py-2 sm:px-4 sm:py-2 rounded-lg shadow-lg animate-fade-in text-sm sm:text-base"
          >
            {message}
          </div>
        ))}
      </div>
    </div>
  );
}
