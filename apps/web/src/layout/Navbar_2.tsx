import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../stores/authStore";
import NavSearch from "../components/NavSearch";
import NotificationBell from "../components/NotificationBell";
export default function Navbar_2() {
  const navigate = useNavigate();
  const name = useAuthStore((s) => s.userName);
  const email = useAuthStore((s) => s.email);
  return (
    <>
      <div className="bg-background-color py-2 px-8 my-2 flex justify-between items-center w-full">
        <div className="flex items-center gap-8">
          <div
            onClick={() => {
              navigate("/home");
            }}
            className=" text-pink"
          >
            <span className="text-lg font-poppins font-bold cursor-pointer">QuizArena</span>
          </div>
          <NavSearch />
        </div>
        <div className="flex items-center gap-6">
          <NotificationBell />
          <div className="flex gap-2">
            <div className="flex flex-col items-end">
              <span className="text-sm ">{name}</span>
              <span className="text-xs text-[#504448]/50">{email ?? ""}</span>
            </div>
            <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-gray-200 text-xl">
              <img
                src="https://lh3.googleusercontent.com/aida-public/AB6AXuDp7s3OnVJ2escgQDPRl8S7TJc1kgYEVcTLCGVa0S5x-M-klNZeyXB-Apc0lU3J0JSXPNUZWRyofJv1qfjMkDswU6DRzdE4akVAbTZgtSBHBGxI3tFw1b_Pg4FJlE1c3Hnk8teOTDlTguhrPND0Pr0EbyaKjndP7i1YiQ9WVkH8ZfrYFhjsg01CCx-myoet1DuqwA8UCJhfMDJavpfkvN9MSx5BquKpDKcNU_r3FBft1CbvU_t9G5KfBuuIVKMz_Nn4qhOd-fvXq50"
                alt=""
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
