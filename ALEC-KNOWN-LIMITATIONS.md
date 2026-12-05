# Limitações conhecidas — integração ALEC 1.0

- A extensão determinística inicial cobre abertura do Bloco de Notas, Explorador e VLC no modo normal. Os testes de deduplicação exercitam os adaptadores normal e Live com uma ferramenta de teste. A observação de janelas na sessão interactiva do utilizador ainda requer execução no equipamento de referência.
- Activação acústica, erros de reconhecimento, condições de ruído, latência de áudio, sessões prolongadas e consumo de CPU/RAM não foram medidos no hardware de referência.
- O teste de correcção de memória verifica persistência e aprovação. Exportação, retenção e novas categorias de memória continuam pendentes.
- A credencial Sigma tem um ciclo DPAPI sintético validado em Windows, incluindo reabertura. A validação funcional da aplicação Sigma, serviço e OCR fica pendente.
- O trabalho de Evolution Engine, aprendizagem por demonstração, motor de missões persistentes, percepção multimodal, Mission Control e compatibilidade Desktop/Remote continua pendente.
- A versão 1.0.0 requer os testes de aceitação da missão antes de alterar a versão, validar a migração, assinar e preparar a release. A 0.8.5 Preview assinada permanece disponível.
