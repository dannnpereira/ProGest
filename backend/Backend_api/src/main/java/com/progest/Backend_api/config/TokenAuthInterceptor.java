package com.progest.Backend_api.config;

import java.util.Optional;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.http.HttpStatus;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * Base dos interceptadores de login (herança + abstração).
 *
 * <p>Os passos que toda área protegida segue ficam aqui, num só lugar:
 * liberar o pre-flight do navegador, ler o token "Bearer", responder 401 sem sessão
 * válida e guardar o usuário logado na requisição para o controller.</p>
 *
 * <p>Cada subclasse diz só o que muda:</p>
 * <ul>
 *   <li>{@link #buscarUsuario(String)}: como achar o dono do token (obrigatório);</li>
 *   <li>{@link #nomeDoAtributo()}: com que nome o usuário fica na requisição (obrigatório);</li>
 *   <li>{@link #motivoDeAcessoNegado(Object, String)}: regra extra de permissão (opcional).</li>
 * </ul>
 *
 * @param <U> tipo do usuário logado (UsuarioErp no ERP, Cliente no site)
 */
public abstract class TokenAuthInterceptor<U> implements HandlerInterceptor {

    private static final String SESSAO_EXPIRADA = "Sessão expirada. Entre novamente.";

    /** Devolve o usuário dono do token, ou vazio se o token não existe ou expirou. */
    protected abstract Optional<U> buscarUsuario(String token);

    /** Nome do atributo da requisição onde o usuário logado fica para o controller. */
    protected abstract String nomeDoAtributo();

    /**
     * Regra extra de permissão. Devolve a mensagem de erro para negar o acesso (403)
     * ou {@code null} para liberar. Por padrão, quem tem sessão válida pode entrar.
     */
    protected String motivoDeAcessoNegado(U usuario, String caminho) {
        return null;
    }

    // final: a ordem dos passos é a mesma para todos; as subclasses mudam só os passos acima.
    @Override
    public final boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler)
            throws Exception {
        // Pre-flight do navegador (CORS) não carrega o token
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }

        Optional<U> usuario = buscarUsuario(tokenDe(request));
        if (usuario.isEmpty()) {
            responder(response, HttpStatus.UNAUTHORIZED, SESSAO_EXPIRADA);
            return false;
        }

        String negado = motivoDeAcessoNegado(usuario.get(), request.getRequestURI());
        if (negado != null) {
            responder(response, HttpStatus.FORBIDDEN, negado);
            return false;
        }

        request.setAttribute(nomeDoAtributo(), usuario.get());
        return true;
    }

    /** Lê o token do cabeçalho "Authorization: Bearer ...". */
    public static String tokenDe(HttpServletRequest request) {
        String cabecalho = request.getHeader("Authorization");
        if (cabecalho != null && cabecalho.regionMatches(true, 0, "Bearer ", 0, 7)) {
            return cabecalho.substring(7).trim();
        }
        return null;
    }

    private static void responder(HttpServletResponse response, HttpStatus status, String mensagem)
            throws java.io.IOException {
        response.setStatus(status.value());
        response.setContentType("application/json;charset=UTF-8");
        response.getWriter().write("{\"message\":\"" + mensagem + "\"}");
    }
}
