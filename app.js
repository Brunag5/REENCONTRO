
const $ = selector => document.querySelector(selector);

const API_URL = "http://127.0.0.1:8000";

let cameraStream = null;
let searchFiles = [];


// ======================================================
// COMUNICAÇÃO COM A API
// ======================================================

async function api(url, options = {}) {
    let response;

    try {
        response = await fetch(`${API_URL}${url}`, options);
    } catch {
        throw new Error(
            "Não foi possível conectar à API. Verifique o servidor na porta 8000."
        );
    }

    const data = await response.json().catch(() => ({
        detail: "Resposta inválida do servidor."
    }));

    if (!response.ok) {
        throw new Error(data.detail || "Falha na operação.");
    }

    return data;
}


// ======================================================
// MENSAGENS
// ======================================================

function message(element, text, error = false) {
    element.innerHTML = "";

    const div = document.createElement("div");
    div.className = "result" + (error ? " error" : "");
    div.textContent = text;

    element.appendChild(div);
}


// ======================================================
// NAVEGAÇÃO
// ======================================================

document.querySelectorAll(".tab").forEach(button => {
    button.addEventListener("click", () => {
        document.querySelectorAll(".tab").forEach(item => {
            item.classList.toggle("active", item === button);
        });

        ["search", "register", "people"].forEach(view => {
            $("#" + view).classList.toggle(
                "hidden",
                view !== button.dataset.view
            );
        });

        if (button.dataset.view !== "search") {
            stopCamera();
        }

        if (button.dataset.view === "people") {
            loadPeople();
        }
    });
});


// ======================================================
// CÂMERA
// ======================================================

async function startCamera() {
    const video = $("#cameraVideo");
    const status = $("#cameraStatus");

    if (!navigator.mediaDevices?.getUserMedia) {
        status.textContent =
            "Câmera indisponível. Acesse pelo endereço local ou HTTPS.";
        return;
    }

    try {
        stopCamera();

        status.textContent = "Solicitando autorização para usar a câmera...";

        cameraStream = await navigator.mediaDevices.getUserMedia({
            video: {
                facingMode: "user"
            },
            audio: false
        });

        video.srcObject = cameraStream;
        video.hidden = false;

        await video.play();

        $("#capturePhoto").disabled = false;
        $("#stopCamera").disabled = false;
        $("#startCamera").disabled = true;

        status.textContent = "Câmera ligada. Posicione o rosto e capture a fotografia.";

    } catch (error) {
        status.textContent =
            error.name === "NotAllowedError"
                ? "Acesso à câmera negado. Autorize o uso nas permissões do navegador."
                : "Não foi possível abrir a câmera: " + error.message;
    }
}

function stopCamera() {
    if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
        cameraStream = null;
    }

    const video = $("#cameraVideo");

    if (video) {
        video.pause();
        video.srcObject = null;
        video.hidden = true;
    }

    if ($("#capturePhoto")) {
        $("#capturePhoto").disabled = true;
    }

    if ($("#stopCamera")) {
        $("#stopCamera").disabled = true;
    }

    if ($("#startCamera")) {
        $("#startCamera").disabled = false;
    }
}

function capturePhoto() {
    const video = $("#cameraVideo");
    const canvas = $("#cameraCanvas");

    if (!cameraStream || !video.videoWidth) {
        $("#cameraStatus").textContent =
            "A câmera ainda não está pronta.";
        return;
    }

    if (searchFiles.length >= 10) {
        $("#cameraStatus").textContent =
            "Você já selecionou o limite de 10 fotografias.";
        return;
    }

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const context = canvas.getContext("2d");
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(blob => {
        if (!blob) {
            $("#cameraStatus").textContent =
                "Não foi possível capturar a imagem.";
            return;
        }

        const file = new File(
            [blob],
            `captura-${Date.now()}.jpg`,
            { type: "image/jpeg" }
        );

        searchFiles.push(file);
        renderSearchPreview();

        $("#cameraStatus").textContent =
            "Fotografia capturada com sucesso.";
    }, "image/jpeg", 0.92);
}

$("#startCamera").addEventListener("click", startCamera);
$("#capturePhoto").addEventListener("click", capturePhoto);
$("#stopCamera").addEventListener("click", () => {
    stopCamera();
    $("#cameraStatus").textContent = "Câmera desligada.";
});


// ======================================================
// PRÉ-VISUALIZAÇÃO DAS FOTOGRAFIAS DE PESQUISA
// ======================================================

$("#searchPhoto").addEventListener("change", event => {
    const selected = [...event.target.files];

    if (selected.length + searchFiles.length > 10) {
        alert("O limite é de 10 fotografias por pesquisa.");
        event.target.value = "";
        return;
    }

    searchFiles.push(...selected);
    event.target.value = "";

    renderSearchPreview();
});

function renderSearchPreview() {
    const host = $("#searchPreview");
    host.innerHTML = "";

    searchFiles.forEach((file, index) => {
        const card = document.createElement("div");
        card.className = "preview-card";

        const image = document.createElement("img");
        image.alt = `Fotografia selecionada ${index + 1}`;

        const imageUrl = URL.createObjectURL(file);
        image.src = imageUrl;

        image.onload = () => URL.revokeObjectURL(imageUrl);

        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "Remover";

        remove.addEventListener("click", () => {
            searchFiles.splice(index, 1);
            renderSearchPreview();
        });

        card.append(image, remove);
        host.appendChild(card);
    });

    $("#searchCount").textContent =
        searchFiles.length === 0
            ? "Nenhuma fotografia selecionada."
            : `${searchFiles.length} fotografia(s) selecionada(s).`;
}


// ======================================================
// PESQUISA FACIAL
// ======================================================

$("#searchForm").addEventListener("submit", async event => {
    event.preventDefault();

    const button = event.submitter;
    const output = $("#searchOutput");

    if (searchFiles.length === 0) {
        message(output, "Selecione ou capture pelo menos uma fotografia.", true);
        return;
    }

    button.disabled = true;
    button.textContent = "Analisando fotografias...";

    try {
        const formData = new FormData();

        searchFiles.forEach(file => {
            formData.append("photos", file);
        });

        formData.append("limit", "10");

        const data = await api("/api/search", {
            method: "POST",
            body: formData
        });

        output.innerHTML = "";

        const box = document.createElement("div");
        box.className = "result";

        const heading = document.createElement("strong");
        heading.textContent = data.message;
        box.appendChild(heading);

        const count = document.createElement("p");
        count.textContent =
            `Fotografias analisadas: ${data.query_photo_count ?? searchFiles.length}`;
        box.appendChild(count);

        (data.matches || []).forEach(match => {
            const row = document.createElement("div");
            row.className = "match";

            const name = document.createElement("strong");
            name.textContent = match.name;

            const similarity = document.createElement("small");
            similarity.textContent =
                `Similaridade matemática: ${match.similarity_display}%`;

            const age = document.createElement("small");
            age.textContent =
                match.reference_photo_age != null
                    ? `Idade na fotografia de referência: ${match.reference_photo_age} anos`
                    : "Idade da fotografia de referência não informada.";

            const status = document.createElement("small");
            status.className = "flag";
            status.textContent =
                match.above_experimental_threshold
                    ? "Acima do limite experimental"
                    : "Abaixo do limite experimental";

            row.append(name, similarity, age, status);
            box.appendChild(row);
        });

        const notice = document.createElement("p");
        notice.textContent = data.notice || "";
        box.appendChild(notice);

        output.appendChild(box);

    } catch (error) {
        message(output, error.message, true);
    } finally {
        button.disabled = false;
        button.textContent = "Iniciar comparação";
    }
});


// ======================================================
// CADASTRO - FOTOGRAFIAS E IDADES
// ======================================================

$("#regPhotos").addEventListener("change", event => {
    const files = [...event.target.files];

    if (files.length > 10) {
        alert("Selecione no máximo 10 fotografias.");
        event.target.value = "";
        return;
    }

    const host = $("#ageFields");
    const preview = $("#registerPreview");

    host.innerHTML = "";
    preview.innerHTML = "";

    files.forEach((file, index) => {
        const card = document.createElement("div");
        card.className = "preview-card";

        const image = document.createElement("img");
        const imageUrl = URL.createObjectURL(file);
        image.src = imageUrl;
        image.alt = `Fotografia de cadastro ${index + 1}`;
        image.onload = () => URL.revokeObjectURL(imageUrl);

        card.appendChild(image);
        preview.appendChild(card);

        const label = document.createElement("label");
        label.textContent =
            `Idade aproximada na fotografia ${index + 1} (opcional)`;

        const input = document.createElement("input");
        input.type = "number";
        input.min = "0";
        input.max = "120";
        input.placeholder = "Ex.: 8";
        input.dataset.age = "1";

        label.appendChild(input);
        host.appendChild(label);
    });
});


// ======================================================
// SALVAR CADASTRO
// ======================================================

$("#registerForm").addEventListener("submit", async event => {
    event.preventDefault();

    const form = event.currentTarget;
    const button = event.submitter;
    const output = $("#registerOutput");
    const files = [...$("#regPhotos").files];

    if (!files.length) {
        message(output, "Selecione pelo menos uma fotografia.", true);
        return;
    }

    if (files.length > 10) {
        message(output, "O limite é de 10 fotografias.", true);
        return;
    }

    button.disabled = true;
    button.textContent = "Salvando cadastro...";

    try {
        const formData = new FormData(form);

        const ages = [
            ...$("#ageFields").querySelectorAll("input")
        ].map(input => input.value);

        formData.append("ages", ages.join(","));

        files.forEach(file => {
            formData.append("photos", file);
        });

        const data = await api("/api/people", {
            method: "POST",
            body: formData
        });

        message(
            output,
            `${data.message} ${data.name}: ${data.photos} fotografia(s).`
        );

        form.reset();
        $("#ageFields").innerHTML = "";
        $("#registerPreview").innerHTML = "";

    } catch (error) {
        message(output, error.message, true);
    } finally {
        button.disabled = false;
        button.textContent = "Salvar cadastro";
    }
});


// ======================================================
// LISTAR PESSOAS
// ======================================================

async function loadPeople() {
    const host = $("#peopleOutput");
    host.textContent = "Carregando cadastros...";

    try {
        const people = await api("/api/people");

        host.innerHTML = "";

        if (!people.length) {
            host.textContent = "Nenhuma pessoa cadastrada.";
            return;
        }

        people.forEach(person => {
            const row = document.createElement("div");
            row.className = "person";

            const info = document.createElement("div");

            const name = document.createElement("strong");
            name.textContent = person.name;

            const details = document.createElement("small");
            details.textContent =
                `${person.photo_count} fotografia(s) cadastrada(s)`;

            info.append(name, details);

            const deleteButton = document.createElement("button");
            deleteButton.className = "danger";
            deleteButton.textContent = "Excluir";

            deleteButton.addEventListener("click", async () => {
                if (!confirm(`Deseja realmente excluir ${person.name}?`)) {
                    return;
                }

                try {
                    await api(`/api/people/${person.id}`, {
                        method: "DELETE"
                    });

                    loadPeople();
                } catch (error) {
                    alert(error.message);
                }
            });

            row.append(info, deleteButton);
            host.appendChild(row);
        });

    } catch (error) {
        host.textContent = error.message;
    }
}

$("#reload").addEventListener("click", loadPeople);


// ======================================================
// INICIALIZAÇÃO
// ======================================================

async function checkAPI() {
    try {
        const data = await api("/api/health");
        console.log("REENCONTRO conectado:", data);
    } catch (error) {
        console.error("Falha na conexão:", error.message);
    }
}

checkAPI();
