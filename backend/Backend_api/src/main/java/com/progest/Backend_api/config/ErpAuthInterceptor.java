package com.progest.Backend_api.config;

import com.progest.Backend_api.model.PerfilErp;
import com.progest.Backend_api.model.UsuarioErp;
import com.progest.Backend_api.services.SessaoErpService;

import java.util.List;
import java.util.Optional;

import org.springframework.stereotype.Component;

// Barra qualquer chamada para /api/erp/** sem um token de sessao valido.
// Toda rota nova do ERP que ficar debaixo de /api/erp/ ja nasce protegida.
// Herda de TokenAuthInterceptor os passos comuns; aqui fica so o que e do ERP:
// buscar o usuario da equipe e a regra de perfil (ADMIN x FUNCIONARIO).
@Component
public class ErpAuthInterceptor extends TokenAuthInterceptor<UsuarioErp> {

    public static final String ATRIBUTO_USUARIO = "usuarioErp";

    // Funcionario so acessa a propria sessao e o que for da Producao.
    // Toda rota nova do ERP fica restrita ao ADMIN ate ser liberada aqui.
    private static final List<String> ROTAS_FUNCIONARIO = List.of("/api/erp/sessao", "/api/erp/producao");

    private final SessaoErpService sessoes;

    public ErpAuthInterceptor(SessaoErpService sessoes) {
        this.sessoes = sessoes;
    }

    @Override
    protected Optional<UsuarioErp> buscarUsuario(String token) {
        return sessoes.usuarioDoToken(token);
    }

    @Override
    protected String nomeDoAtributo() {
        return ATRIBUTO_USUARIO;
    }

    @Override
    protected String motivoDeAcessoNegado(UsuarioErp usuario, String caminho) {
        return podeAcessar(usuario.getPerfil(), caminho) ? null : "Seu acesso não permite esta área.";
    }

    public static boolean podeAcessar(PerfilErp perfil, String caminho) {
        if (perfil == PerfilErp.ADMIN) {
            return true;
        }
        return ROTAS_FUNCIONARIO.stream().anyMatch(r -> caminho.equals(r) || caminho.startsWith(r + "/"));
    }
}
