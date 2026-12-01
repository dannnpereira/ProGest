package com.progest.Backend_api;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.env.PropertiesPropertySourceLoader;
import org.springframework.core.io.FileSystemResource;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * O Spring le arquivos .properties como ISO-8859-1. Um acento salvo em UTF-8 (o padrao do editor)
 * aparece quebrado na tela: "Funcionário" vira "FuncionÃ¡rio". Nos valores, o acento precisa
 * ser escrito como á. Comentarios podem ter qualquer texto.
 */
class PropertiesSemAcentoTests {

    private static final Path RECURSOS = Path.of("src/main/resources");

    @ParameterizedTest
    @ValueSource(strings = {"application.properties", "application-prod.properties", "local.properties.example"})
    void valoresSoComAscii(String arquivo) throws IOException {
        List<String> problemas = new ArrayList<>();
        List<String> linhas = Files.readAllLines(RECURSOS.resolve(arquivo), StandardCharsets.UTF_8);
        for (int i = 0; i < linhas.size(); i++) {
            String linha = linhas.get(i).strip();
            if (linha.startsWith("#") || linha.startsWith("!")) continue;
            if (!StandardCharsets.US_ASCII.newEncoder().canEncode(linha)) {
                problemas.add(arquivo + ":" + (i + 1) + " -> " + linha);
            }
        }
        assertTrue(problemas.isEmpty(),
                "Acento escrito direto em .properties (use \\u00e1 e afins):\n" + String.join("\n", problemas));
    }

    @Test
    void nomePadraoDoFuncionarioChegaComAcentoCorreto() throws IOException {
        var fontes = new PropertiesPropertySourceLoader()
                .load("app", new FileSystemResource(RECURSOS.resolve("application.properties")));
        String valor = String.valueOf(fontes.get(0).getProperty("progest.funcionario.nome"));
        assertEquals("${FUNCIONARIO_NOME:Funcionário}", valor);
    }
}
