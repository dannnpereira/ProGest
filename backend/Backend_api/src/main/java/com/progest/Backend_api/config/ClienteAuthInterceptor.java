package com.progest.Backend_api.config;

import com.progest.Backend_api.model.Cliente;
import com.progest.Backend_api.services.SessaoClienteService;

import java.util.Optional;

import org.springframework.stereotype.Component;

// Área do cliente do site (/api/conta/**): exige o token da sessão do cliente.
// Herda de TokenAuthInterceptor os passos comuns; aqui fica só como achar o cliente.
// Não sobrescreve motivoDeAcessoNegado: todo cliente logado acessa a própria conta.
@Component
public class ClienteAuthInterceptor extends TokenAuthInterceptor<Cliente> {

    public static final String ATRIBUTO_CLIENTE = "clienteLogado";

    private final SessaoClienteService sessoes;

    public ClienteAuthInterceptor(SessaoClienteService sessoes) {
        this.sessoes = sessoes;
    }

    @Override
    protected Optional<Cliente> buscarUsuario(String token) {
        return sessoes.clienteDoToken(token);
    }

    @Override
    protected String nomeDoAtributo() {
        return ATRIBUTO_CLIENTE;
    }
}
