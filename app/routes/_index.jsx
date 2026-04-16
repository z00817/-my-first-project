import { useEffect } from "react";
import { useNavigate } from "@remix-run/react";

export default function Index() {
  const navigate = useNavigate();

  useEffect(() => {
    // 重定向到利润计算器页面
    navigate("/app/profit-calculator");
  }, [navigate]);

  return (
    <div>
      <h1>订单利润计算器</h1>
      <p>正在重定向到应用主页面...</p>
    </div>
  );
}
