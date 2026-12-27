import { useCallback, useMemo, useState } from "react";
import {
  checkPayment as checkPaymentApi,
  fetchAllOrders,
  markOrderCollected,
  markOrderReady,
} from "../api/orders.api.js";
import { usePolling } from "./usePolling.js";

export function useAllOrders(pollMs = 2000) {
  const [orders, setOrders] = useState([]);

  const refresh = useCallback(async () => setOrders(await fetchAllOrders()), []);
  usePolling(refresh, pollMs);

  // Refreshes even when a step is refused: another owner screen may have done it
  // first, and the new list then shows where the order really is.
  const withRefresh = useCallback(
    (apiCall) =>
      async (...args) => {
        try {
          return await apiCall(...args);
        } finally {
          await refresh();
        }
      },
    [refresh],
  );

  const checkPayment = useMemo(() => withRefresh(checkPaymentApi), [withRefresh]);
  const markReady = useMemo(() => withRefresh(markOrderReady), [withRefresh]);
  const markCollected = useMemo(() => withRefresh(markOrderCollected), [withRefresh]);

  return { orders, checkPayment, markReady, markCollected };
}