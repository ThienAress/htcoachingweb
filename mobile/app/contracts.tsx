import { workoutParams } from "@htcoaching/contracts";
import { Redirect, useLocalSearchParams } from "expo-router";
import { ClientContract } from "../src/contracts/ClientContract";

export default function ContractRoute() {
  const params = workoutParams.safeParse({ id: useLocalSearchParams<{ id?: string }>().id });
  if (!params.success) return <Redirect href="/" />;
  return <ClientContract key={params.data.id} id={params.data.id} />;
}
