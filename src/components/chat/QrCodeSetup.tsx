import React from 'react'
import { QrCode, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface QrCodeSetupProps {
  isGenerating: boolean
  qrCodeBase64: string | null
  pollErrors: number
  onRetry: () => void
}

export function QrCodeSetup({ isGenerating, qrCodeBase64, pollErrors, onRetry }: QrCodeSetupProps) {
  return (
    <div className="h-[calc(100vh-8rem)] animate-fade-in flex items-center justify-center bg-background rounded-2xl shadow-elevation border border-border overflow-hidden">
      <div className="glass-card p-8 flex flex-col items-center justify-center text-center max-w-md w-full mx-4">
        <div className="w-16 h-16 rounded-full bg-primary flex items-center justify-center text-white mb-6">
          <QrCode className="w-8 h-8" />
        </div>
        <h2 className="font-serif text-2xl font-semibold text-primary mb-4">
          Conecte seu WhatsApp
        </h2>
        <div className="w-64 h-64 bg-white rounded-xl border border-border flex items-center justify-center mb-6 overflow-hidden">
          {isGenerating ? (
            <div className="flex flex-col items-center justify-center space-y-4">
              <Loader2 className="w-10 h-10 animate-spin text-primary" />
              <p className="text-sm font-medium text-primary animate-pulse">Gerando código...</p>
            </div>
          ) : qrCodeBase64 ? (
            <img
              src={
                qrCodeBase64.startsWith('data:')
                  ? qrCodeBase64
                  : `data:image/png;base64,${qrCodeBase64}`
              }
              alt="QR Code"
              className="w-56 h-56 object-contain mix-blend-multiply"
            />
          ) : pollErrors >= 5 ? (
            <div className="flex flex-col items-center justify-center space-y-4 p-4 text-center">
              <p className="text-sm text-destructive font-medium">Conexão instável</p>
              <Button variant="outline" onClick={onRetry}>
                Tentar novamente
              </Button>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center space-y-4">
              <Loader2 className="w-10 h-10 animate-spin text-primary" />
              <p className="text-sm font-medium text-primary animate-pulse">
                Aguardando QR Code...
              </p>
            </div>
          )}
        </div>
        {pollErrors >= 5 ? (
          <p className="text-sm text-destructive text-balance">
            Não foi possível comunicar com o servidor. Verifique as configurações e tente novamente.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground text-balance">
            Abra o WhatsApp no seu celular, acesse "Aparelhos Conectados" e aponte a câmera.
          </p>
        )}
      </div>
    </div>
  )
}
