import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import App from "./App.jsx";

vi.mock("./api", () => ({
  api: {
    summary: vi.fn().mockResolvedValue({ total_products: 4, total_categories: 2, total_units: 18, inventory_value: "950.00", low_stock: 1, out_of_stock: 0 }),
    products: vi.fn().mockResolvedValue([]),
    categories: vi.fn().mockResolvedValue([]),
    inventory: vi.fn().mockResolvedValue([]),
    inactive: vi.fn().mockResolvedValue([])
  }
}));

describe("Inventory App", () => {
  beforeEach(() => vi.clearAllMocks());

  it("muestra el dashboard y los indicadores", async () => {
    render(<App />);
    expect(await screen.findByText("Tu inventario, bajo control.")).toBeInTheDocument();
    expect(await screen.findByText("Productos activos")).toBeInTheDocument();
    expect(await screen.findByText("4")).toBeInTheDocument();
  });

  it("permite navegar a la sección de existencias", async () => {
    render(<App />);
    fireEvent.click(screen.getAllByRole("button", { name: /Existencias/ })[0]);    expect(await screen.findByText("Existencias actuales")).toBeInTheDocument();
  });

  it("permite abrir la sección de productos inactivos", async () => {
    render(<App />);
    fireEvent.click(screen.getAllByRole("button", { name: /Inactivos/ })[0]);
    expect(await screen.findByText("Productos inactivos")).toBeInTheDocument();
  });
});
