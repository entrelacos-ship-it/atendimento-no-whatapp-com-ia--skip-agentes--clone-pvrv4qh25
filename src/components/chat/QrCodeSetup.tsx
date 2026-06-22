import React from 'react'
import { Loader2, QrCode, AlertTriangle, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface QrCodeSetupProps {
  isGenerating: boolean
  qrCodeBase64: string | null
  pollErrors: number
  rawState: string | null
  onRetry: () => void
  onDisconnect?: () => void
  errorMessage?: string | null
}

export function QrCodeSetup({
  isGenerating,
  qrCodeBase64,
  pollErrors,
  rawState,
  onRetry,
  onDisconnect,
  errorMessage,
}: QrCodeSetupProps) {
  const hasError = pollErrors > 0 || errorMessage

  return (
    <div className="h-[calc(100vh-8rem)] animate-fade-in flex flex-col items-center justify-center bg-background rounded-2xl shadow-elevation border border-border overflow-hidden p-6 text-center">
      <div className="glass-card max-w-md w-full border rounded-xl p-8 flex flex-col items-center min-h-[360px] justify-center mx-4">
        {!qrCodeBase64 && !isGenerating && !hasError && (
          <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center text-primary mb-6">
            <QrCode className="w-8 h-8" />
          </div>
        )}

        <h2 className="font-serif text-2xl font-semibold text-foreground mb-6">
          Conectar WhatsApp
        </h2>

        {isGenerating ? (
          <div className="flex flex-col items-center space-y-4">
            <Loader2 className="w-10 h-10 animate-spin text-primary" />
            <p className="text-muted-foreground text-sm font-medium">Gerando QR Code...</p>
          </div>
        ) : hasError && !qrCodeBase64 ? (
          <div className="flex flex-col items-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center text-destructive mb-2">
              <AlertTriangle className="w-8 h-8" />
            </div>
            <p className="text-destructive font-medium text-sm text-balance px-4">
              {errorMessage || 'Conexão instável. Não foi possível gerar o QR Code.'}
            </p>
            <div className="flex flex-col gap-2 mt-4 w-full px-8">
              <Button onClick={onRetry} variant="default" className="rounded-xl w-full">
                <RefreshCw className="w-4 h-4 mr-2" />
                Tentar novamente
              </Button>
              {onDisconnect && (
                <Button
                  onClick={onDisconnect}
                  variant="outline"
                  className="rounded-xl w-full border-destructive/30 text-destructive hover:bg-destructive/10"
                >
                  Desconectar Instância
                </Button>
              )}
            </div>
          </div>
        ) : qrCodeBase64 ? (
          <div className="flex flex-col items-center space-y-6 w-full">
            <div className="bg-white p-4 rounded-2xl shadow-sm border">
              <img
                src={
                  qrCodeBase64.startsWith('data:')
                    ? qrCodeBase64
                    : `data:image/png;base64,${qrCodeBase64}`
                }
                alt="WhatsApp QR Code"
                className="w-64 h-64 object-contain"
              />
            </div>
            <div className="bg-muted/50 rounded-lg p-4 w-full text-left">
              <p className="text-sm text-muted-foreground">
                1. Abra o WhatsApp no seu celular
                <br />
                2. Toque em <strong>Mais opções</strong> (três pontos) ou{' '}
                <strong>Configurações</strong>
                <br />
                3. Toque em <strong>Aparelhos conectados</strong>
                <br />
                4. Aponte a câmera para esta tela
              </p>
            </div>

            {onDisconnect && (
              <Button
                onClick={onDisconnect}
                variant="ghost"
                className="text-muted-foreground hover:text-foreground"
              >
                Cancelar conexão
              </Button>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center space-y-4">
            <p className="text-muted-foreground text-sm text-balance">
              {rawState === 'creating'
                ? 'Inicializando conexão no servidor...'
                : 'Aguardando inicialização da sessão...'}
            </p>
            <div className="flex flex-col gap-2 mt-2 w-full px-8">
              <Button onClick={onRetry} variant="default" className="rounded-xl w-full">
                <RefreshCw className="w-4 h-4 mr-2" />
                Gerar QR Code
              </Button>
              {onDisconnect && (
                <Button onClick={onDisconnect} variant="outline" className="rounded-xl w-full">
                  Resetar Conexão
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
