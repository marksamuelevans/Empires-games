import { createRoot } from "react-dom/client";
import App from "./App";
import "./style.css";

const root = createRoot(document.getElementById("root")!);
const mock = import.meta.env.DEV && new URLSearchParams(location.search).get("mock");

if (mock) import("./mock").then(({ Mock }) => root.render(<Mock name={mock} />));
else root.render(<App />);
