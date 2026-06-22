routerAdd(
  'POST',
  '/backend/v1/whatsapp/create-instance',
  (e) => {
    const body = e.requestInfo().body || {}
    let instanceName = body.instanceName
    let record = null

    // Tentar encontrar uma instância existente do usuário se não foi passado o nome
    if (!instanceName) {
      try {
        record = $app.findFirstRecordByFilter('whatsapp_instances', 'user_id = {:userId}', {
          userId: e.auth.id,
        })
        instanceName = record.getString('instance_name')
      } catch (_) {}
    }

    if (!instanceName) {
      instanceName = 'wapp_' + e.auth.id + '_' + Date.now()
    } else if (!record) {
      try {
        record = $app.findFirstRecordByFilter('whatsapp_instances', 'instance_name = {:name}', {
          name: instanceName,
        })
      } catch (_) {}
    }

    // Período de sincronização inicial em dias.
    const allowedPeriods = [0, 1, 7, 30, 90]
    let syncPeriodDays = 7
    if (
      typeof body.syncPeriodDays === 'number' &&
      allowedPeriods.indexOf(body.syncPeriodDays) >= 0
    ) {
      syncPeriodDays = body.syncPeriodDays
    }

    const urlStr = $secrets.get('EVOLUTION_API_URL') || ''
    const apiUrl = urlStr.endsWith('/') ? urlStr.slice(0, -1) : urlStr
    const apiKey = $secrets.get('EVOLUTION_API_KEY') || ''

    if (!apiUrl || !apiKey) {
      return e.badRequestError(
        'Evolution API config missing. Certifique-se de configurar EVOLUTION_API_URL e EVOLUTION_API_KEY.',
      )
    }

    const headers = {
      apikey: apiKey,
      'Content-Type': 'application/json',
    }

    // Tenta limpar a instância antiga na Evolution API se estiver desconectada
    if (
      record &&
      (record.getString('status') === 'disconnected' || record.getString('status') === 'closed')
    ) {
      try {
        $http.send({
          url: apiUrl + '/instance/logout/' + instanceName,
          method: 'DELETE',
          headers,
          timeout: 5,
        })
      } catch (_) {}
      try {
        $http.send({
          url: apiUrl + '/instance/delete/' + instanceName,
          method: 'DELETE',
          headers,
          timeout: 5,
        })
      } catch (_) {}
    }

    let webhookUrl = $secrets.get('PB_WEBHOOK_URL') || ''
    if (!webhookUrl) {
      const proto = e.request.header.get('X-Forwarded-Proto') || 'https'
      const host = e.request.host
      webhookUrl = proto + '://' + host + '/backend/v1/whatsapp/webhook'
    }

    const webhookConfig = webhookUrl
      ? {
          enabled: true,
          url: webhookUrl,
          byEvents: false,
          base64: true,
          events: [
            'APPLICATION_STARTUP',
            'QRCODE_UPDATED',
            'MESSAGES_SET',
            'MESSAGES_UPSERT',
            'MESSAGES_UPDATE',
            'MESSAGES_DELETE',
            'SEND_MESSAGE',
            'CONTACTS_SET',
            'CONTACTS_UPSERT',
            'CONTACTS_UPDATE',
            'PRESENCE_UPDATE',
            'CHATS_SET',
            'CHATS_UPSERT',
            'CHATS_UPDATE',
            'CHATS_DELETE',
            'GROUPS_UPSERT',
            'GROUP_UPDATE',
            'GROUP_PARTICIPANTS_UPDATE',
            'CONNECTION_UPDATE',
            'CALL',
          ],
        }
      : undefined

    let res = null
    try {
      res = $http.send({
        url: apiUrl + '/instance/create',
        method: 'POST',
        headers: headers,
        body: JSON.stringify({
          instanceName: instanceName,
          qrcode: true,
          integration: 'WHATSAPP-BAILEYS',
          reject_call: true,
          alwaysOnline: true,
          syncFullHistory: true,
          webhook: webhookConfig,
        }),
        timeout: 15,
      })
    } catch (err) {
      return e.badRequestError('Erro de rede ao criar instância na Evolution API: ' + String(err))
    }

    function extractQr(json) {
      if (!json) return ''
      if (json.qrcode && json.qrcode.base64) return json.qrcode.base64
      if (json.qrcode && json.qrcode.code && json.qrcode.code !== '200') return json.qrcode.code
      if (json.base64) return json.base64
      if (json.pairingCode) return json.pairingCode
      if (json.code && json.code !== '200') return json.code
      return ''
    }

    // Se já existe na Evolution API, faz o fallback para o connect
    let isAlreadyExists = false
    if (res.statusCode >= 400) {
      let rawMsg = res.json?.message || res.json?.error || ''
      let msg = Array.isArray(rawMsg)
        ? rawMsg.join(' ')
        : typeof rawMsg === 'string'
          ? rawMsg
          : JSON.stringify(rawMsg)

      if (msg.toLowerCase().includes('already exists') || msg.toLowerCase().includes('já existe')) {
        isAlreadyExists = true
      } else if (res.statusCode === 403 || res.statusCode === 409) {
        isAlreadyExists = true
      }
    }

    if (isAlreadyExists) {
      try {
        res = $http.send({
          url: apiUrl + '/instance/connect/' + instanceName,
          method: 'GET',
          headers: headers,
          timeout: 15,
        })
      } catch (err) {
        return e.badRequestError('Erro de rede ao reconectar instância: ' + String(err))
      }
    }

    let qrcodeBase64 = extractQr(res.json)

    // Fallback Connection Call: If the initial creation response does not contain QR data,
    // the hook must immediately call GET /instance/connect/{instanceName}
    if (!qrcodeBase64 && res.statusCode >= 200 && res.statusCode < 300 && !isAlreadyExists) {
      try {
        const connectRes = $http.send({
          url: apiUrl + '/instance/connect/' + instanceName,
          method: 'GET',
          headers: headers,
          timeout: 15,
        })
        if (connectRes.statusCode >= 200 && connectRes.statusCode < 300) {
          qrcodeBase64 = extractQr(connectRes.json)
          res = connectRes // Usa a resposta do connect para os outros campos
        }
      } catch (err) {
        // Ignora erro no fallback e usa a resposta original
      }
    }

    let instanceId = ''
    let instanceHash = ''
    let state = 'creating'

    if (res.statusCode >= 200 && res.statusCode < 300) {
      if (res.json && res.json.instance && res.json.instance.instanceId) {
        instanceId = res.json.instance.instanceId
      } else if (res.json && res.json.instanceId) {
        instanceId = res.json.instanceId
      }

      if (res.json && res.json.hash) {
        instanceHash = res.json.hash
      }

      const instanceState =
        (res.json && res.json.instance && res.json.instance.state) ||
        (res.json && res.json.state) ||
        ''
      if (instanceState === 'open' || instanceState === 'connected') {
        state = 'connected'
      }

      if (qrcodeBase64) {
        state = 'qrcode'
      }
    } else {
      let rawMsg = res.json?.message || res.json?.error || ''
      let errorMsg = Array.isArray(rawMsg)
        ? rawMsg.join(' ')
        : typeof rawMsg === 'string'
          ? rawMsg
          : JSON.stringify(rawMsg)

      const isAlreadyExistsErr =
        errorMsg.toLowerCase().includes('already exists') ||
        errorMsg.toLowerCase().includes('já existe')

      if (isAlreadyExistsErr && record) {
        return e.json(200, {
          success: true,
          instanceName: record.getString('instance_name'),
          qrCode: record.getString('qrcode_base64'),
          status: record.getString('status'),
        })
      }

      if (!errorMsg) {
        errorMsg = `A API Evolution retornou o erro ${res.statusCode}. Verifique se a instância já existe ou os dados da conexão.`
      }

      return e.badRequestError(errorMsg)
    }

    if (!record) {
      let accountId = ''
      try {
        const member = $app.findFirstRecordByFilter('account_members', 'user_id = {:userId}', {
          userId: e.auth.id,
        })
        accountId = member.getString('account_id')
      } catch (_) {}

      const col = $app.findCollectionByNameOrId('whatsapp_instances')
      record = new Record(col)
      record.set('user_id', e.auth.id)
      if (accountId) record.set('account_id', accountId)
      record.set('instance_name', instanceName)
    }

    if (instanceId) record.set('instance_id', instanceId)
    if (instanceHash) record.set('instance_hash', instanceHash)

    record.set('status', state)
    try {
      record.set('qrcode_base64', qrcodeBase64)
    } catch (_) {}
    try {
      record.set('sync_period_days', syncPeriodDays)
    } catch (_) {}

    // Marca a importação se ainda não está conectado
    if (state === 'qrcode') {
      try {
        record.set('is_importing_history', true)
        record.set('import_messages_count', 0)
        record.set('import_started_at', new Date().toISOString().replace('T', ' '))
        record.set('import_finished_at', '')
      } catch (_) {}
    }

    $app.save(record)

    return e.json(200, {
      success: true,
      instanceName: instanceName,
      qrCode: qrcodeBase64,
      status: state,
    })
  },
  $apis.requireAuth(),
)
