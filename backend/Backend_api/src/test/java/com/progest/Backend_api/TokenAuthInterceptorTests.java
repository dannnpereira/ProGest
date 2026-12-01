package com.progest.Backend_api;

import com.progest.Backend_api.config.ClienteAuthInterceptor;
import com.progest.Backend_api.config.ErpAuthInterceptor;
import com.progest.Backend_api.config.TokenAuthInterceptor;

import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.junit.jupiter.api.Assertions.*;

/** Os passos comuns da classe base valem para qualquer subclasse. */
class TokenAuthInterceptorTests {

    /** Subclasse mínima: o único token válido é "ok", e a rota /bloqueada é negada. */
    static class InterceptadorDeTeste extends TokenAuthInterceptor<String> {
        @Override
        protected Optional<String> buscarUsuario(String token) {
            return "ok".equals(token) ? Optional.of("Maria") : Optional.empty();
        }

        @Override
        protected String nomeDoAtributo() {
            return "usuario";
        }

        @Override
        protected String motivoDeAcessoNegado(String usuario, String caminho) {
            return caminho.equals("/bloqueada") ? "Sem acesso." : null;
        }
    }

    private final InterceptadorDeTeste interceptador = new InterceptadorDeTeste();

    private MockHttpServletRequest requisicao(String metodo, String caminho, String token) {
        MockHttpServletRequest req = new MockHttpServletRequest(metodo, caminho);
        if (token != null) req.addHeader("Authorization", "Bearer " + token);
        return req;
    }

    @Test
    void tokenValidoGuardaOUsuarioNaRequisicao() throws Exception {
        var req = requisicao("GET", "/livre", "ok");
        assertTrue(interceptador.preHandle(req, new MockHttpServletResponse(), null));
        assertEquals("Maria", req.getAttribute("usuario"));
    }

    @Test
    void semTokenResponde401() throws Exception {
        var resp = new MockHttpServletResponse();
        assertFalse(interceptador.preHandle(requisicao("GET", "/livre", null), resp, null));
        assertEquals(401, resp.getStatus());
        assertTrue(resp.getContentAsString().contains("Sessão expirada"));
    }

    @Test
    void regraDaSubclasseResponde403() throws Exception {
        var resp = new MockHttpServletResponse();
        assertFalse(interceptador.preHandle(requisicao("GET", "/bloqueada", "ok"), resp, null));
        assertEquals(403, resp.getStatus());
    }

    @Test
    void preFlightDoNavegadorPassaSemToken() throws Exception {
        assertTrue(interceptador.preHandle(requisicao("OPTIONS", "/livre", null), new MockHttpServletResponse(), null));
    }

    @Test
    void tokenDeLeOCabecalhoBearer() {
        assertEquals("abc", TokenAuthInterceptor.tokenDe(requisicao("GET", "/", "abc")));
        assertNull(TokenAuthInterceptor.tokenDe(requisicao("GET", "/", null)));
    }

    @Test
    void osDoisInterceptadoresDoSistemaHerdamDaBase() {
        assertTrue(TokenAuthInterceptor.class.isAssignableFrom(ErpAuthInterceptor.class));
        assertTrue(TokenAuthInterceptor.class.isAssignableFrom(ClienteAuthInterceptor.class));
    }
}
