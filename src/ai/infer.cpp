// Only this helper maps the model. No server or network, and no prompts in argv.
#include <llama/llama.h>
#include <iostream>
#include <vector>
#include <string>
#include <algorithm>
#include <cstdlib>
#include <cstring>
#include <memory>
#include <unistd.h>

static void quiet(ggml_log_level level, const char *message, void *) {
    if (level == GGML_LOG_LEVEL_ERROR) std::cerr << message;
}
static int generate(const char *modelPath, const std::string &prompt, unsigned seed, float temp) {
    auto mp = llama_model_default_params();
    mp.n_gpu_layers = 99;
    auto m = std::unique_ptr<llama_model, decltype(&llama_model_free)>(
        llama_model_load_from_file(modelPath, mp), llama_model_free);
    if (!m) return 2;
    const auto *vocab = llama_model_get_vocab(m.get());
    const int nt = -llama_tokenize(vocab, prompt.data(), (int)prompt.size(), nullptr, 0, true, true);
    if (nt < 1 || nt > 8000) return 3;
    std::vector<llama_token> input(nt);
    if (llama_tokenize(vocab, prompt.data(), (int)prompt.size(), input.data(), nt, true, true) < 0) return 4;
    auto cp = llama_context_default_params();
    const int limit = 440;
    cp.n_ctx = std::max(1024, nt + limit + 5);
    cp.n_batch = std::min(1024, nt);
    cp.n_threads = 4;
    cp.n_threads_batch = 4;
    cp.no_perf = true;
    auto ctx = std::unique_ptr<llama_context, decltype(&llama_free)>(
        llama_init_from_model(m.get(), cp), llama_free);
    if (!ctx) return 5;
    auto sam = std::unique_ptr<llama_sampler, decltype(&llama_sampler_free)>(
        llama_sampler_chain_init(llama_sampler_chain_default_params()), llama_sampler_free);
    if (temp < 0.01f) {
        llama_sampler_chain_add(sam.get(), llama_sampler_init_greedy());
    } else {
        llama_sampler_chain_add(sam.get(), llama_sampler_init_top_k(32));
        llama_sampler_chain_add(sam.get(), llama_sampler_init_penalties(llama_vocab_n_tokens(vocab), 72, 1.08f, 0.01f, 0.05f));
        llama_sampler_chain_add(sam.get(), llama_sampler_init_top_p(0.88f, 1));
        llama_sampler_chain_add(sam.get(), llama_sampler_init_temp(temp));
        llama_sampler_chain_add(sam.get(), llama_sampler_init_dist(seed));
    }
    auto batch = std::unique_ptr<llama_batch_ext, decltype(&llama_batch_ext_free)>(
        llama_batch_ext_init(ctx.get()), llama_batch_ext_free);
    auto feed = [&](const llama_token *tokens, int n, int start, bool output) {
        llama_batch_ext_clear(batch.get());
        for (int i=0; i<n; ++i) {
            int idx = llama_batch_ext_add_token(batch.get(), 0, tokens[i]);
            llama_pos p = start+i;
            llama_batch_ext_set_pos(batch.get(),idx,&p);
        }
        if (output) llama_batch_ext_set_output_logits(batch.get(),n-1,true);
        return llama_process(ctx.get(), LLAMA_PROCESS_TYPE_DECODE, batch.get());
    };
    const int parent = getppid();
    for (int offset=0; offset<nt;) {
        int n=std::min((int)cp.n_batch,nt-offset);
        if (feed(input.data()+offset,n,offset,offset+n==nt)!=0) return 6;
        offset+=n;
    }
    for (int i=0; i<limit; i++) {
        if (!(i%12) && getppid()!=parent) return 7;
        auto token = llama_sampler_sample(sam.get(),ctx.get(),-1);
        if (llama_vocab_is_eog(vocab,token)) break;
        char bytes[1024];
        auto length = llama_token_to_piece(vocab,token,bytes,sizeof(bytes),0,false);
        if (length<0) return 8;
        std::cout.write(bytes,length).flush();
        if (feed(&token,1,nt+i,true)!=0) return 9;
    }
    std::cout << std::endl;
    return 0;
}
int main(int argc, char **argv) {
    if (argc<2) return 1;
    std::string prompt{std::istreambuf_iterator<char>(std::cin),{}};
    if (prompt.empty() || prompt.size() > 100000) return 1;
    llama_log_set(quiet,nullptr);
    llama_backend_init();
    int rc=generate(argv[1],prompt,argc>2?strtoul(argv[2],nullptr,10):1,argc>3?strtod(argv[3],nullptr):0.33);
    llama_backend_free();
    return rc;
}
