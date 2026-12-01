import { Logo } from "@repo/ui/components/Logo";
import { Button } from "@repo/ui/components/ui/Button";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { AuthForm } from "../../types/auth";
import { useMutation } from "@tanstack/react-query";
import { api } from "../../utils/axiosInterceptor";
import { useAuthStore } from "../../stores/authStore";
import useErrorStore from "../../stores/errorStore";
import useSuccessStore from "../../stores/SuccessStore";
import { X } from "lucide-react";

export default function Login() {
  const navigate = useNavigate();
  const setError = useErrorStore((s) => s.setError);
  const setMessage = useSuccessStore((s) => s.setMessage);
  const setIsAuthenticate = useAuthStore((s) => s.setIsAuthenticate);
  const setToken = useAuthStore((s) => s.setToken);
  const loginMutation = useMutation({
    mutationFn: async (data: AuthForm) => {
      const response = await api.post("/api/v1/user/auth/login", data);
      return response.data;
    },
    onSuccess: (data) => {
      // console.log("response from login endpoint ", data);
      setIsAuthenticate(true);
      setToken(data.token, data.id, data.userName, data.email);
      navigate("/home");
      setMessage("Welcome back to Quizarena !");
    },
    onError: (err: Error | any) => {
      // console.log("something went wrong while signed up : ", err);
      if (err.message === "Network Error") {
        // console.log("No internet connection");
        setError("notification", "Network Error", "No internet connection");
      } else if (err.response?.data?.message) {
        // console.log(err.response.data.errors);
        setError("notification", "Server Error", err.response.data.message);
      } else {
        // console.log("Something went wrong. Please try again.");
        setError(
          "notification",
          "Application Error",
          "Something went wrong. Please try again.",
        );
      }
    },
  });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AuthForm>({
    defaultValues: {
      email: "",
      password: "",
    },
  });

  function onSubmit(data: AuthForm) {
    // console.log("login form data : ", data);
    loginMutation.mutate(data);
  }
  return (
    <>
      <div
        onClick={() => navigate("/")}
        className="fixed top-0 left-0 w-full h-full backdrop-blur-[2px] z-50 flex justify-center items-center"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-[400px] h-[470px] bg-white rounded-xl p-10 flex flex-col"
        >
          <button
            onClick={() => navigate("/")}
            className="flex justify-end text-primary hover:text-pink transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="flex flex-col gap-4 items-center justify-center p-4">
            <div>
              <Logo />
            </div>
            <h1 className="text-sm text-[#504448]">Login to continue</h1>
          </div>
          <form onSubmit={handleSubmit(onSubmit)}>
            <div className="text-primary">
              <div className="flex flex-col gap-1 py-1">
                <label className="text-xs font-semibold uppercase tracking-widest text-[#504448] ml-1">
                  Email
                </label>
                <input
                  type="text"
                  placeholder="bob@gmail.com"
                  className="px-4 py-3 rounded-xl text-[#504448] bg-[#eae8df] text-sm placeholder:text-[#827379]/50"
                  {...register("email", {
                    required: {
                      value: true,
                      message: "**Email is required",
                    },
                  })}
                />
                <span className="text-red-500 text-xs min-h-[16px] flex flex-row-reverse">
                  {errors.email?.message}
                </span>
              </div>
              <div className="flex flex-col gap-1 py-1 ">
                <label className="text-xs font-semibold uppercase tracking-widest text-[#504448] ml-1">
                  Password
                </label>
                <input
                  type="text"
                  placeholder="••••••••"
                  className="px-4 py-3 rounded-xl text-[#504448] bg-[#eae8df] text-sm placeholder:text-[#827379]/50"
                  {...register("password", {
                    required: {
                      value: true,
                      message: "**Password is required",
                    },
                  })}
                />
                <span className="text-red-500 text-xs min-h-[16px] flex flex-row-reverse">
                  {errors.password?.message}
                </span>
              </div>
            </div>
            <div className="flex justify-center items-center text-pink mt-3">
              <Button
                variant="primary"
                type="submit"
                onClick={() => {}}
                loading={loginMutation.isPending}
              >
                Login
              </Button>
            </div>
          </form>
          <div className="mt-3">
            <p className="text-xs text-[#504448] text-center">
              If you have already registered,{" "}
              <span
                onClick={() => {
                  navigate("/auth/signup");
                }}
                className="cursor-pointer text-pink hover:text-pink"
              >
                Signup
              </span>
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
