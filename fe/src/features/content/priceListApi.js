import apiClient from "@/lib/apiClient";

export async function getPriceList() {
  const { data } = await apiClient.get("/info/pricelist");
  return data;
}

export async function savePriceList(priceList) {
  await apiClient.post("/info/pricelist", priceList);
}
