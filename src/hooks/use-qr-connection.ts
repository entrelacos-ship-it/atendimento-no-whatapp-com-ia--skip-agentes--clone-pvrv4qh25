import { useState, useEffect, useCallback, useRef } from 'react'
import { criarInstancia, desconectarInstancia } from '@/services/whatsapp_service'
import { useToast } from '@/hooks/use-toast'
import pb from '@/lib/pocketbase/client'
import { getErrorMessage } from '@/lib/pocketbase/errors'

interface ExistingInstanceLike {
  instance_name: string
  qrcode_base64?: string
  status?: string
}

export function useQrConnection(
  onConnected?: () => void,
  existingInstance?: ExistingInstanceLike | null,
) {
  const { toast } = useToast()
  const [instanceName, setInstanceName] = useState<string | null>(
    existingInstance?.instance_name || null,
  )
  const [qrCodeBase64, setQrCodeBase64] = useState<string | null>(
    existingInstance?.qrcode_base64 || null,
  )
  const [isGenerating, setIsGenerating] = useState(false)
  const [pollErrors, setPollErrors] = useState(0)
  const [rawState, setRawState] = useState<string | null>(existingInstance?.status || null)
  const [connectingSince, setConnectingSince] = useState<number | null>(null)
  const [connectionError, setConnectionError] = useState<string | null>(null)

  const wasConnected = useRef(existingInstance?.status === 'connected')

  useEffect(() => {
    if (existingInstance?.instance_name) {
      setInstanceName(existingInstance.instance_name)
    }

    if (existingInstance?.status) {
      setRawState(existingInstance.status)
      if (existingInstance.status === 'connecting' || existingInstance.status === 'creating') {
        setConnectingSince((prev) => prev || Date.now())
      } else {
        setConnectingSince(null)
      }
    }

    if (existingInstance?.status === 'qrcode' && existingInstance.qrcode_base64) {
      setQrCodeBase64(existingInstance.qrcode_base64)
      setPollErrors(0)
    } else if (existingInstance?.status === 'connected') {
      setQrCodeBase64(null)
      setPollErrors(0)
      if (!wasConnected.current) {
        toast({
          title: 'WhatsApp conectado com sucesso!',
          className: 'bg-green-50 text-green-900 border-green-200',
        })
        if (onConnected) onConnected()
        wasConnected.current = true
      }
    } else if (existingInstance?.status === 'disconnected') {
      wasConnected.current = false
    }
  }, [
    existingInstance?.instance_name,
    existingInstance?.qrcode_base64,
    existingInstance?.status,
    toast,
    onConnected,
  ])

  // Polling Mechanism fallback
  useEffect(() => {
    let interval: any
    if (instanceName && rawState !== 'connected' && rawState !== 'disconnected') {
      interval = setInterval(async () => {
        try {
          const record = await pb
            .collection('whatsapp_instances')
            .getFirstListItem(`instance_name="${instanceName}"`)
          if (record) {
            if (record.status && record.status !== rawState) {
              setRawState(record.status)
            }
            if (record.qrcode_base64 && record.qrcode_base64 !== qrCodeBase64) {
              setQrCodeBase64(record.qrcode_base64)
            }
          }
        } catch (error) {
          // ignore or handle lightly
        }
      }, 5000)
    }
    return () => {
      if (interval) clearInterval(interval)
    }
  }, [instanceName, rawState, qrCodeBase64])

  const generateQrCode = useCallback(async () => {
    setIsGenerating(true)
    setPollErrors(0)
    setConnectionError(null)
    try {
      const res = await criarInstancia(existingInstance?.instance_name)
      setInstanceName(res.instanceName)
      if (res.qrCode) {
        setQrCodeBase64(res.qrCode)
      } else if (res.qrcodeBase64) {
        setQrCodeBase64(res.qrcodeBase64)
      }
      if (res.status) {
        setRawState(res.status)
      }
    } catch (e: any) {
      setPollErrors(5)

      if (e?.status === 401) {
        pb.authStore.clear()
        return
      }

      const errMsg = getErrorMessage(e)
      setConnectionError(errMsg || 'Não foi possível gerar o QR Code.')

      toast({
        title: 'Falha na conexão',
        description:
          errMsg || 'Não foi possível gerar o QR Code. Verifique sua conexão e tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setIsGenerating(false)
    }
  }, [toast, existingInstance?.instance_name])

  const disconnect = useCallback(async (name: string) => {
    try {
      await desconectarInstancia(name)
      setInstanceName(null)
      setQrCodeBase64(null)
      setRawState(null)
      setConnectingSince(null)
      wasConnected.current = false
    } catch (e) {
      console.error(e)
    }
  }, [])

  return {
    instanceName,
    qrCodeBase64,
    isGenerating,
    pollErrors,
    rawState,
    connectingSince,
    generateQrCode,
    disconnect,
    connectionError,
  }
}
