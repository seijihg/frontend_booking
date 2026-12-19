import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  deleteSmsTemplate,
  getSmsTemplates,
  putSmsTemplate,
  sendSmsTemplateTest,
} from "@/api/smsTemplateApi";
import { salonKeys } from "@/hooks/useSalon";
import type { SmsTemplateKind } from "@/types/smsTemplate";

export function useSmsTemplates(salonId: number) {
  return useQuery({
    queryKey: salonKeys.smsTemplates(salonId),
    queryFn: () => getSmsTemplates(salonId),
    enabled: !!salonId,
    staleTime: 5 * 60 * 1000,
  });
}

// Both mutations return the full template set, so the cache is replaced in one step.
export function useUpdateSmsTemplate(salonId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ kind, body }: { kind: SmsTemplateKind; body: string }) =>
      putSmsTemplate(salonId, kind, body),
    retry: false, // a 400/403 does not get better on retry
    onSuccess: (data) => {
      queryClient.setQueryData(salonKeys.smsTemplates(salonId), data);
    },
  });
}

export function useResetSmsTemplate(salonId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (kind: SmsTemplateKind) => deleteSmsTemplate(salonId, kind),
    retry: false,
    onSuccess: (data) => {
      queryClient.setQueryData(salonKeys.smsTemplates(salonId), data);
    },
  });
}

// Sends the draft to the caller's own phone; nothing to cache.
export function useSendSmsTemplateTest(salonId: number) {
  return useMutation({
    mutationFn: ({ kind, body }: { kind: SmsTemplateKind; body: string }) =>
      sendSmsTemplateTest(salonId, kind, body),
    retry: false,
  });
}
